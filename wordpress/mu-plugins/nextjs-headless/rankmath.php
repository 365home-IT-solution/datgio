<?php
/**
 * Tương thích Rank Math (chế độ Headless CMS Support / endpoint rankmath/v1/getHead).
 *
 * 1. Rank Math chỉ xuất <title> khi theme khai báo `title-tag`; CMS headless thường dùng theme
 *    trống → getHead mất title. Luôn bật title-tag.
 * 2. getHead giả lập request WordPress theo URL; đường dẫn của "SEO trang" (vd /san-pham/) không
 *    có trong WordPress nên ra head của trang 404. Ánh xạ đường dẫn đó sang bài seo_page tương ứng.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action(
	'after_setup_theme',
	function () {
		if ( 'rankmath' === nextjs_seo_provider() ) {
			add_theme_support( 'title-tag' );
		}
	},
	99
);

/**
 * Đang chạy trong rankmath/v1/getHead? Đánh dấu trước khi callback của Rank Math chạy, vì khi
 * Rank Math gọi lại wp() thì query_vars (rest_route) bị đặt lại.
 */
function nextjs_is_rankmath_get_head( $set = null ) {
	static $active = false;
	if ( null !== $set ) {
		$active = (bool) $set;
	}
	return $active;
}

add_filter(
	'rest_request_before_callbacks',
	function ( $response, $handler, $request ) {
		if ( 0 === strpos( (string) $request->get_route(), '/rankmath/v1/getHead' ) ) {
			nextjs_is_rankmath_get_head( true );
		}
		return $response;
	},
	10,
	3
);

add_filter(
	'request',
	function ( $query_vars ) {
		if ( ! function_exists( 'nextjs_find_seo_page_by_path' ) || ! nextjs_is_rankmath_get_head() ) {
			return $query_vars;
		}
		$uri  = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_unslash( $_SERVER['REQUEST_URI'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$path = nextjs_normalize_path( '' === $uri ? '/' : $uri );
		if ( 0 === strpos( $path, '/wp-json/' ) ) {
			return $query_vars; // chưa phải lượt giả lập của Rank Math
		}

		$seo_page = nextjs_find_seo_page_by_path( $path );
		if ( ! $seo_page || 'publish' !== get_post_status( $seo_page ) ) {
			return $query_vars;
		}

		// Rank Math đặt is_home = true cho "/" sau wp(); đặt lại để dùng SEO của "SEO trang"
		// thay vì thiết lập Homepage. Rank Math gọi do_action( 'wp' ) ngay trước khi xuất head.
		add_action(
			'wp',
			function () {
				$GLOBALS['wp_query']->is_home = false;
			},
			0
		);

		return array(
			'post_type' => NEXTJS_SEO_PAGE_TYPE,
			'p'         => $seo_page,
		);
	},
	99
);
