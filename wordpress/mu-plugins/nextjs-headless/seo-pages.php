<?php
/**
 * "SEO trang": quản lý SEO (title, description, ảnh OG, robots, schema) của các trang nghiệp vụ
 * do Next.js dựng (trang chủ, sản phẩm, liên hệ...). WordPress KHÔNG chứa nội dung trang này.
 *
 * Mỗi mục có "Đường dẫn Next.js" (vd `/`, `/san-pham/`). Permalink của mục = home_url(đường dẫn),
 * nên canonical / og:url / schema do Yoast hoặc Rank Math sinh ra trỏ đúng trang Next.js.
 *
 * GET /wp-json/nextjs/v1/seo-pages   Danh sách {id, path, modified_gmt, noindex}
 * GET /wp-json/wp/v2/seo-pages/<id>  Chi tiết (yoast_head_json, nextjs_seo)
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const NEXTJS_SEO_PAGE_TYPE = 'seo_page';
const NEXTJS_SEO_PAGE_META = '_nextjs_path';

add_action(
	'init',
	function () {
		register_post_type(
			NEXTJS_SEO_PAGE_TYPE,
			array(
				'labels'              => array(
					'name'          => 'SEO trang',
					'singular_name' => 'SEO trang',
					'add_new'       => 'Thêm SEO trang',
					'add_new_item'  => 'Thêm SEO cho một trang Next.js',
					'edit_item'     => 'Sửa SEO trang',
					'all_items'     => 'Tất cả SEO trang',
					'search_items'  => 'Tìm SEO trang',
					'not_found'     => 'Chưa có SEO trang nào',
				),
				'description'         => 'SEO của các trang nghiệp vụ trên website Next.js',
				// public = true để Yoast / Rank Math hiện hộp SEO và xuất yoast_head_json.
				// Giao diện WP vẫn bị redirect sang Next.js (frontend.php).
				'public'              => true,
				'exclude_from_search' => true,
				'show_in_nav_menus'   => false,
				'show_in_rest'        => true,
				'rest_base'           => 'seo-pages',
				'has_archive'         => false,
				'rewrite'             => array( 'slug' => 'nextjs-seo-page' ),
				'menu_icon'           => 'dashicons-search',
				'menu_position'       => 21,
				'supports'            => array( 'title', 'thumbnail', 'revisions' ),
				'capability_type'     => 'page',
				'map_meta_cap'        => true,
			)
		);

		register_post_meta(
			NEXTJS_SEO_PAGE_TYPE,
			NEXTJS_SEO_PAGE_META,
			array(
				'type'              => 'string',
				'single'            => true,
				'show_in_rest'      => true,
				'sanitize_callback' => 'nextjs_normalize_path',
				'auth_callback'     => function () {
					return current_user_can( 'edit_pages' );
				},
			)
		);
	}
);

// Nhận SEO trong field nextjs_seo + webhook revalidate
add_filter(
	'nextjs_seo_post_types',
	function ( $types ) {
		$types[] = NEXTJS_SEO_PAGE_TYPE;
		return $types;
	}
);
add_filter(
	'nextjs_webhook_post_types',
	function ( $types ) {
		$types[] = NEXTJS_SEO_PAGE_TYPE;
		return $types;
	}
);

// Trình soạn thảo cổ điển: chỉ cần tiêu đề + hộp SEO, không cần khối nội dung
add_filter(
	'use_block_editor_for_post_type',
	function ( $use, $post_type ) {
		return NEXTJS_SEO_PAGE_TYPE === $post_type ? false : $use;
	},
	10,
	2
);

/**
 * Đường dẫn Next.js của một SEO trang.
 */
function nextjs_seo_page_path( $post_id ) {
	$path = (string) get_post_meta( $post_id, NEXTJS_SEO_PAGE_META, true );
	return '' === $path ? '' : nextjs_normalize_path( $path );
}

// Permalink = trang Next.js tương ứng → canonical / og:url / schema của plugin SEO trỏ đúng chỗ
add_filter(
	'post_type_link',
	function ( $link, $post ) {
		if ( NEXTJS_SEO_PAGE_TYPE !== $post->post_type ) {
			return $link;
		}
		$path = nextjs_seo_page_path( $post->ID );
		return '' === $path ? $link : home_url( $path );
	},
	10,
	2
);

/**
 * Hộp nhập đường dẫn.
 */
add_action(
	'add_meta_boxes',
	function () {
		add_meta_box(
			'nextjs_seo_page_path',
			'Đường dẫn trên website Next.js',
			function ( $post ) {
				wp_nonce_field( 'nextjs_seo_page_path', 'nextjs_seo_page_nonce' );
				$path = nextjs_seo_page_path( $post->ID );
				printf(
					'<p><input type="text" name="nextjs_path" value="%s" class="widefat" placeholder="/san-pham/" required></p>
					<p class="description">Đường dẫn trang trên website (bắt đầu bằng <code>/</code>). Ví dụ: <code>/</code> là trang chủ, <code>/blog/</code> là trang danh sách bài viết.
					Trang phải đã tồn tại trên Next.js — WordPress chỉ quản lý SEO của trang đó.</p>',
					esc_attr( $path )
				);
			},
			NEXTJS_SEO_PAGE_TYPE,
			'normal',
			'high'
		);
	}
);

add_action(
	'save_post_' . NEXTJS_SEO_PAGE_TYPE,
	function ( $post_id ) {
		if ( ! isset( $_POST['nextjs_seo_page_nonce'] ) || ! wp_verify_nonce( sanitize_text_field( wp_unslash( $_POST['nextjs_seo_page_nonce'] ) ), 'nextjs_seo_page_path' ) ) {
			return;
		}
		if ( ! current_user_can( 'edit_post', $post_id ) || ! isset( $_POST['nextjs_path'] ) ) {
			return;
		}
		$path = nextjs_normalize_path( sanitize_text_field( wp_unslash( $_POST['nextjs_path'] ) ) );

		// Không cho 2 SEO trang trùng đường dẫn
		$duplicate = nextjs_find_seo_page_by_path( $path, $post_id );
		if ( $duplicate ) {
			set_transient( 'nextjs_seo_page_error_' . get_current_user_id(), sprintf( 'Đường dẫn %s đã có SEO trang khác (#%d). Chưa lưu đường dẫn.', $path, $duplicate ), 60 );
			return;
		}
		update_post_meta( $post_id, NEXTJS_SEO_PAGE_META, $path );
	}
);

add_action(
	'admin_notices',
	function () {
		$key   = 'nextjs_seo_page_error_' . get_current_user_id();
		$error = get_transient( $key );
		if ( $error ) {
			delete_transient( $key );
			printf( '<div class="notice notice-error"><p>%s</p></div>', esc_html( $error ) );
		}
	}
);

function nextjs_find_seo_page_by_path( $path, $exclude_id = 0 ) {
	$ids = get_posts(
		array(
			'post_type'      => NEXTJS_SEO_PAGE_TYPE,
			'post_status'    => array( 'publish', 'draft', 'pending', 'private' ),
			'meta_key'       => NEXTJS_SEO_PAGE_META, // phpcs:ignore WordPress.DB.SlowDBQuery
			'meta_value'     => $path, // phpcs:ignore WordPress.DB.SlowDBQuery
			'post__not_in'   => $exclude_id ? array( $exclude_id ) : array(),
			'fields'         => 'ids',
			'posts_per_page' => 1,
		)
	);
	return $ids ? (int) $ids[0] : 0;
}

// Cột "Đường dẫn" trong danh sách
add_filter(
	'manage_' . NEXTJS_SEO_PAGE_TYPE . '_posts_columns',
	function ( $columns ) {
		return array_slice( $columns, 0, 2, true ) + array( 'nextjs_path' => 'Đường dẫn Next.js' ) + array_slice( $columns, 2, null, true );
	}
);
add_action(
	'manage_' . NEXTJS_SEO_PAGE_TYPE . '_posts_custom_column',
	function ( $column, $post_id ) {
		if ( 'nextjs_path' === $column ) {
			$path = nextjs_seo_page_path( $post_id );
			echo $path ? '<code>' . esc_html( $path ) . '</code>' : '<em>Chưa đặt</em>';
		}
	},
	10,
	2
);

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'nextjs/v1',
			'/seo-pages',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'permission_callback' => '__return_true',
				'callback'            => 'nextjs_rest_seo_pages',
			)
		);
	}
);

function nextjs_rest_seo_pages() {
	$posts = get_posts(
		array(
			'post_type'      => NEXTJS_SEO_PAGE_TYPE,
			'post_status'    => 'publish',
			'posts_per_page' => 1000,
			'orderby'        => 'ID',
			'order'          => 'ASC',
		)
	);
	$out = array();
	foreach ( $posts as $post ) {
		$path = nextjs_seo_page_path( $post->ID );
		if ( '' === $path ) {
			continue;
		}
		$seo   = nextjs_post_seo( $post->ID );
		$out[] = array(
			'id'           => $post->ID,
			'path'         => $path,
			'title'        => get_the_title( $post ),
			'modified_gmt' => $post->post_modified_gmt,
			'noindex'      => $seo['noindex'],
		);
	}
	return rest_ensure_response( $out );
}
