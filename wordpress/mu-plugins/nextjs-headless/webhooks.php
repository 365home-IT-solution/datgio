<?php
/**
 * Webhook revalidate sang Next.js + nút "Xem trước" dùng Draft Mode của Next.js.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'NEXTJS_URL' ) ) {
	return;
}

/**
 * Post type gửi webhook khi thay đổi.
 */
function nextjs_webhook_post_types() {
	return apply_filters( 'nextjs_webhook_post_types', array( 'post' ) );
}

/**
 * Gửi webhook (không chặn request WordPress). Gộp các sự kiện trùng trong cùng request.
 */
function nextjs_headless_revalidate( array $payload ) {
	static $sent = array();
	if ( ! defined( 'NEXTJS_REVALIDATE_SECRET' ) ) {
		return;
	}
	// Bài vào thùng rác bị WordPress đổi slug thành "<slug>__trashed" TRƯỚC khi hook chạy →
	// phải gửi slug gốc, nếu không Next làm mới sai tag và vẫn phục vụ bài đã xoá.
	foreach ( array( 'slug', 'previous_slug' ) as $field ) {
		if ( ! empty( $payload[ $field ] ) ) {
			$payload[ $field ] = preg_replace( '/__trashed(-\d+)?$/', '', $payload[ $field ] );
		}
	}
	$key = md5( wp_json_encode( $payload ) );
	if ( isset( $sent[ $key ] ) ) {
		return;
	}
	$sent[ $key ] = true;

	wp_remote_post(
		untrailingslashit( NEXTJS_URL ) . '/api/revalidate/',
		array(
			'blocking' => false,
			'timeout'  => 5,
			'headers'  => array(
				'Content-Type'        => 'application/json',
				'x-revalidate-secret' => NEXTJS_REVALIDATE_SECRET,
			),
			'body'     => wp_json_encode( $payload ),
		)
	);
}

/**
 * Bài được đăng (kể cả bài hẹn giờ tới hạn), cập nhật, gỡ đăng hoặc xoá.
 */
add_action(
	'transition_post_status',
	function ( $new_status, $old_status, $post ) {
		if ( wp_is_post_revision( $post ) || wp_is_post_autosave( $post ) ) {
			return;
		}
		if ( ! in_array( $post->post_type, nextjs_webhook_post_types(), true ) ) {
			return;
		}
		if ( 'publish' !== $new_status && 'publish' !== $old_status ) {
			return;
		}
		nextjs_headless_revalidate(
			array(
				'type' => $post->post_type,
				'slug' => $post->post_name,
				'id'   => $post->ID,
			)
		);
	},
	10,
	3
);

/**
 * Lưu bài đã đăng (meta SEO của Yoast/Rank Math lưu sau post, nên dùng hook muộn).
 */
add_action(
	'wp_after_insert_post',
	function ( $post_id, $post ) {
		if ( 'publish' === $post->post_status && in_array( $post->post_type, nextjs_webhook_post_types(), true ) ) {
			nextjs_headless_revalidate(
				array(
					'type' => $post->post_type,
					'slug' => $post->post_name,
					'id'   => $post_id,
				)
			);
		}
	},
	20,
	2
);

/**
 * Xoá vĩnh viễn bài đang đăng (bỏ qua thùng rác) — transition_post_status không chạy.
 */
add_action(
	'before_delete_post',
	function ( $post_id, $post ) {
		if ( $post && 'publish' === $post->post_status && in_array( $post->post_type, nextjs_webhook_post_types(), true ) ) {
			nextjs_headless_revalidate(
				array(
					'type' => $post->post_type,
					'slug' => $post->post_name,
					'id'   => $post_id,
				)
			);
		}
	},
	10,
	2
);

/**
 * Đổi slug bài đã đăng → làm mới cả URL cũ.
 */
add_action(
	'post_updated',
	function ( $post_id, $post_after, $post_before ) {
		if ( 'publish' !== $post_after->post_status || $post_after->post_name === $post_before->post_name ) {
			return;
		}
		if ( ! in_array( $post_after->post_type, nextjs_webhook_post_types(), true ) ) {
			return;
		}
		nextjs_headless_revalidate(
			array(
				'type'          => $post_after->post_type,
				'slug'          => $post_after->post_name,
				'previous_slug' => $post_before->post_name,
				'id'            => $post_id,
			)
		);
	},
	10,
	3
);

/**
 * Chuyên mục, thẻ, tác giả, thiết lập SEO / permalink / đọc, redirect thay đổi → làm mới toàn bộ.
 */
$nextjs_global_hooks = array(
	'edited_term',
	'delete_term',
	'profile_update',
	'permalink_structure_changed',
	'update_option_blog_public',
	'update_option_posts_per_page',
	'update_option_category_base',
	'update_option_tag_base',
	'update_option_timezone_string',
	'update_option_wpseo',
	'update_option_wpseo_titles',
	'update_option_wpseo_social',
	'update_option_wpseo-premium-redirects-base',
	'update_option_rank-math-options-general',
	'update_option_rank-math-options-titles',
	'rank_math/redirection/saved',
);
foreach ( $nextjs_global_hooks as $nextjs_hook ) {
	add_action(
		$nextjs_hook,
		function () {
			nextjs_headless_revalidate( array( 'type' => 'all' ) );
		}
	);
}
unset( $nextjs_global_hooks, $nextjs_hook );

/**
 * Nút "Xem trước" → Draft Mode của Next.js.
 */
add_filter(
	'preview_post_link',
	function ( $link, $post ) {
		if ( ! defined( 'NEXTJS_PREVIEW_SECRET' ) || 'post' !== $post->post_type ) {
			return $link;
		}
		return add_query_arg(
			array(
				'secret' => rawurlencode( NEXTJS_PREVIEW_SECRET ),
				'type'   => 'post',
				'id'     => $post->ID,
			),
			untrailingslashit( NEXTJS_URL ) . '/api/draft/'
		);
	},
	10,
	2
);
