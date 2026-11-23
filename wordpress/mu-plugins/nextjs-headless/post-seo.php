<?php
/**
 * REST field `nextjs_seo` trên bài viết: dữ liệu SEO đã chuẩn hoá cho Yoast / Rank Math.
 * Chỉ được tính khi request có yêu cầu field này (WordPress tự bỏ qua nếu dùng _fields khác).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Post type có field `nextjs_seo`. Module khác (vd SEO trang) có thể thêm vào qua filter.
 */
function nextjs_seo_post_types() {
	return apply_filters( 'nextjs_seo_post_types', array( 'post' ) );
}

add_action(
	'rest_api_init',
	function () {
		register_rest_field(
			nextjs_seo_post_types(),
			'nextjs_seo',
			array(
				'get_callback' => function ( $post_arr ) {
					return nextjs_post_seo( (int) $post_arr['id'] );
				},
				'schema'       => array(
					'description' => 'SEO đã chuẩn hoá cho Next.js',
					'type'        => 'object',
					'context'     => array( 'view', 'edit' ),
					'readonly'    => true,
				),
			)
		);
	}
);

/**
 * Vá lỗi Yoast ở môi trường không phải production (staging/local):
 * Yoast không lưu indexable nên id = null, và bộ nhớ đệm meta (khoá theo id) trả về
 * cùng một kết quả cho MỌI bài trong một request REST danh sách → yoast_head_json sai.
 * Xoá bộ nhớ đệm trước mỗi bài (REST gọi setup_postdata → action 'the_post').
 */
function nextjs_yoast_reset_memoizer() {
	static $needed = null;
	if ( ! function_exists( 'YoastSEO' ) || ! class_exists( '\Yoast\WP\SEO\Memoizers\Meta_Tags_Context_Memoizer' ) ) {
		return;
	}
	if ( null === $needed ) {
		try {
			$needed = ! YoastSEO()->helpers->indexable->should_index_indexables();
		} catch ( Throwable $e ) {
			$needed = true;
		}
	}
	if ( $needed ) {
		YoastSEO()->classes->get( \Yoast\WP\SEO\Memoizers\Meta_Tags_Context_Memoizer::class )->clear();
	}
}
add_action(
	'the_post',
	function () {
		if ( defined( 'REST_REQUEST' ) && REST_REQUEST ) {
			nextjs_yoast_reset_memoizer();
		}
	}
);

/**
 * Số từ (hỗ trợ tiếng Việt — str_word_count không đếm được chữ có dấu).
 */
function nextjs_word_count( $html ) {
	$text = trim( wp_strip_all_tags( strip_shortcodes( (string) $html ) ) );
	if ( '' === $text ) {
		return 0;
	}
	return count( preg_split( '/\s+/u', $text ) );
}

function nextjs_post_seo( $post_id ) {
	$post     = get_post( $post_id );
	$provider = nextjs_seo_provider();
	$out      = array(
		'provider'               => $provider,
		'noindex'                => false,
		'nofollow'               => false,
		'canonical'              => null,
		'has_custom_title'       => false,
		'has_custom_description' => false,
		'focus_keyword'          => null,
		'breadcrumb_title'       => null,
		'primary_category'       => null,
		'image'                  => null,
		'word_count'             => $post ? nextjs_word_count( $post->post_content ) : 0,
	);
	if ( ! $post ) {
		return $out;
	}

	$primary_id = 0;

	if ( 'yoast' === $provider ) {
		// Giá trị robots hiệu lực (đã tính mặc định theo post type, không chỉ meta riêng)
		if ( function_exists( 'YoastSEO' ) ) {
			nextjs_yoast_reset_memoizer();
			$meta = YoastSEO()->meta->for_post( $post_id );
			if ( $meta ) {
				$robots          = (array) $meta->robots;
				$out['noindex']  = isset( $robots['index'] ) && 'noindex' === $robots['index'];
				$out['nofollow'] = isset( $robots['follow'] ) && 'nofollow' === $robots['follow'];
			}
		}
		$out['canonical']              = nextjs_nullable( get_post_meta( $post_id, '_yoast_wpseo_canonical', true ) );
		$out['has_custom_title']       = '' !== (string) get_post_meta( $post_id, '_yoast_wpseo_title', true );
		$out['has_custom_description'] = '' !== (string) get_post_meta( $post_id, '_yoast_wpseo_metadesc', true );
		$out['focus_keyword']          = nextjs_nullable( get_post_meta( $post_id, '_yoast_wpseo_focuskw', true ) );
		$out['breadcrumb_title']       = nextjs_nullable( get_post_meta( $post_id, '_yoast_wpseo_bctitle', true ) );
		$primary_id                    = (int) get_post_meta( $post_id, '_yoast_wpseo_primary_category', true );
	} elseif ( 'rankmath' === $provider ) {
		$robots = get_post_meta( $post_id, 'rank_math_robots', true );
		if ( empty( $robots ) ) {
			// Mặc định theo post type (Titles & Meta → Posts)
			$robots = 'on' === nextjs_rankmath_option( 'titles', 'pt_' . $post->post_type . '_custom_robots' )
				? (array) nextjs_rankmath_option( 'titles', 'pt_' . $post->post_type . '_robots', array() )
				: array();
		}
		$robots                        = (array) $robots;
		$out['noindex']                = in_array( 'noindex', $robots, true );
		$out['nofollow']               = in_array( 'nofollow', $robots, true );
		$out['canonical']              = nextjs_nullable( get_post_meta( $post_id, 'rank_math_canonical_url', true ) );
		$out['has_custom_title']       = '' !== (string) get_post_meta( $post_id, 'rank_math_title', true );
		$out['has_custom_description'] = '' !== (string) get_post_meta( $post_id, 'rank_math_description', true );
		$keywords                      = explode( ',', (string) get_post_meta( $post_id, 'rank_math_focus_keyword', true ) );
		$out['focus_keyword']          = nextjs_nullable( $keywords[0] );
		$out['breadcrumb_title']       = nextjs_nullable( get_post_meta( $post_id, 'rank_math_breadcrumb_title', true ) );
		$primary_id                    = (int) get_post_meta( $post_id, 'rank_math_primary_category', true );
	}

	// Chuyên mục chính: do plugin SEO chọn, nếu không có thì lấy chuyên mục đầu tiên
	if ( 'post' === $post->post_type ) {
		$term = $primary_id ? get_term( $primary_id, 'category' ) : null;
		if ( ! $term || is_wp_error( $term ) ) {
			$terms = get_the_terms( $post_id, 'category' );
			$term  = ( is_array( $terms ) && $terms ) ? $terms[0] : null;
		}
		if ( $term ) {
			$out['primary_category'] = array(
				'id'   => (int) $term->term_id,
				'name' => html_entity_decode( $term->name ),
				'slug' => $term->slug,
			);
		}
	}

	$thumbnail_id = get_post_thumbnail_id( $post_id );
	if ( $thumbnail_id ) {
		$src = wp_get_attachment_image_src( $thumbnail_id, 'full' );
		if ( $src ) {
			$out['image'] = array(
				'url'    => $src[0],
				'width'  => (int) $src[1],
				'height' => (int) $src[2],
				'alt'    => (string) get_post_meta( $thumbnail_id, '_wp_attachment_image_alt', true ),
			);
		}
	}

	return $out;
}
