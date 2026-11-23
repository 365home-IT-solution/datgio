<?php
/**
 * Khoá API của WordPress cho website headless.
 *
 * REST API (/wp-json, ?rest_route=) chỉ trả dữ liệu khi:
 *   - người gọi đã đăng nhập (trình soạn thảo Gutenberg dùng cookie + nonce, Application Password
 *     dùng cho xem trước bản nháp), hoặc
 *   - request có header `X-Nextjs-Key` khớp NEXTJS_API_KEY (server Next.js), hoặc
 *   - route nằm trong danh sách công khai (filter `nextjs_public_rest_routes`).
 * Ngoài ra: tắt XML-RPC, bỏ link khám phá /wp-json trong header.
 *
 * Bật bằng cách khai báo trong wp-config.php (giống WORDPRESS_API_KEY của Next.js):
 *   define( 'NEXTJS_API_KEY', '...chuỗi ngẫu nhiên dài...' );
 * Chưa khai báo → không khoá gì (tương thích ngược).
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'NEXTJS_API_KEY' ) || '' === NEXTJS_API_KEY ) {
	return;
}

/**
 * Request có khoá hợp lệ của server Next.js?
 */
function nextjs_has_valid_api_key() {
	$key = isset( $_SERVER['HTTP_X_NEXTJS_KEY'] ) ? (string) wp_unslash( $_SERVER['HTTP_X_NEXTJS_KEY'] ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
	return '' !== $key && hash_equals( (string) NEXTJS_API_KEY, $key );
}

/**
 * Trình duyệt của người đã đăng nhập wp-admin? Một số request của trình soạn thảo (vd
 * GET /wp/v2/) không kèm nonce nên WordPress xử lý như ẩn danh — vẫn cho qua, vì WordPress
 * chỉ trả dữ liệu mức công khai cho những request đó.
 */
function nextjs_has_logged_in_cookie() {
	return (bool) wp_validate_auth_cookie( '', 'logged_in' );
}

/**
 * Chặn ở rest_pre_dispatch: lúc này WordPress đã xác thực xong (cookie + nonce,
 * Application Password), nên is_user_logged_in() là đáng tin.
 */
add_filter(
	'rest_pre_dispatch',
	function ( $result, $server, $request ) {
		if ( null !== $result || is_user_logged_in() || nextjs_has_valid_api_key() || nextjs_has_logged_in_cookie() ) {
			return $result;
		}

		$route  = (string) $request->get_route();
		$public = (array) apply_filters( 'nextjs_public_rest_routes', array() );
		foreach ( $public as $prefix ) {
			if ( 0 === strpos( $route, $prefix ) ) {
				return $result;
			}
		}

		return new WP_Error(
			'nextjs_api_private',
			'API của website này không công khai.',
			array( 'status' => 401 )
		);
	},
	1,
	3
);

// Không quảng bá địa chỉ API
remove_action( 'wp_head', 'rest_output_link_wp_head', 10 );
remove_action( 'template_redirect', 'rest_output_link_header', 11 );
remove_action( 'xmlrpc_rsd_apis', 'rest_output_rsd' );

// XML-RPC: website headless không dùng (đích tấn công dò mật khẩu phổ biến).
// Cần cho app/Jetpack cũ thì define( 'NEXTJS_ALLOW_XMLRPC', true ).
if ( ! defined( 'NEXTJS_ALLOW_XMLRPC' ) || ! NEXTJS_ALLOW_XMLRPC ) {
	add_filter( 'xmlrpc_enabled', '__return_false' );
	add_filter( 'xmlrpc_methods', '__return_empty_array' );
	remove_action( 'wp_head', 'rsd_link' );
}
