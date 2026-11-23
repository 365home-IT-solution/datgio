<?php
/**
 * Giao diện WordPress không phục vụ người đọc: mọi URL công khai 301 sang Next.js
 * để tránh nội dung trùng lặp bị index trên domain CMS.
 * Giữ nguyên: wp-admin, wp-login, REST API, cron, xem trước, file tĩnh.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'NEXTJS_URL' ) || ( defined( 'NEXTJS_REDIRECT_FRONTEND' ) && ! NEXTJS_REDIRECT_FRONTEND ) ) {
	return;
}

/**
 * Sitemap của Yoast / Rank Math được xử lý trước template_redirect → chặn sớm ở init.
 */
add_action(
	'init',
	function () {
		$path = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ), PHP_URL_PATH ) : ''; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		if ( preg_match( '#/(sitemap_index|sitemap|[a-z_-]+-sitemap\d*)\.xml$#', $path ) || preg_match( '#/(sitemap\.xsl|main-sitemap\.xsl)$#', $path ) ) {
			wp_redirect( untrailingslashit( NEXTJS_URL ) . '/sitemap.xml', 301, 'Nextjs Headless' ); // phpcs:ignore WordPress.Security.SafeRedirect
			exit;
		}
	},
	0
);

add_action(
	'template_redirect',
	function () {
		if ( is_admin() || wp_doing_ajax() || wp_doing_cron() || is_preview() || ( defined( 'REST_REQUEST' ) && REST_REQUEST ) ) {
			return;
		}

		$path = isset( $_SERVER['REQUEST_URI'] ) ? (string) wp_parse_url( wp_unslash( $_SERVER['REQUEST_URI'] ), PHP_URL_PATH ) : '/'; // phpcs:ignore WordPress.Security.ValidatedSanitizedInput
		$home = (string) wp_parse_url( home_url( '/' ), PHP_URL_PATH );
		if ( $home && '/' !== $home && 0 === strpos( $path, $home ) ) {
			$path = '/' . substr( $path, strlen( $home ) );
		}

		// File không tồn tại (uploads, ảnh, PDF...) → để WordPress trả 404.
		// Next.js proxy /wp-content/uploads/* về đây; nếu redirect ngược sang Next sẽ thành vòng lặp.
		if ( 0 === strpos( $path, '/wp-content/' ) || 0 === strpos( $path, '/app/uploads/' ) || preg_match( '#\.(?!xml$)[a-z0-9]{2,5}$#i', $path ) ) {
			return;
		}

		// Feed & sitemap của WordPress → bản của Next.js
		if ( is_feed() ) {
			$path = '/feed.xml';
		} elseif ( preg_match( '#^/(sitemap_index|sitemap|[a-z_-]+-sitemap\d*)\.xml$#', $path ) ) {
			$path = '/sitemap.xml';
		}

		wp_redirect( untrailingslashit( NEXTJS_URL ) . $path, 301, 'Nextjs Headless' ); // phpcs:ignore WordPress.Security.SafeRedirect
		exit;
	},
	0
);

// File không tồn tại: WordPress mặc định thêm "/" cuối (redirect_canonical) → qua proxy của Next
// người dùng bị đưa sang domain CMS. Trả 404 thẳng.
add_filter(
	'redirect_canonical',
	function ( $redirect_url, $requested_url ) {
		$path = (string) wp_parse_url( $requested_url, PHP_URL_PATH );
		if ( 0 === strpos( $path, '/wp-content/' ) || 0 === strpos( $path, '/app/uploads/' ) || preg_match( '#\.[a-z0-9]{2,5}$#i', $path ) ) {
			return false;
		}
		return $redirect_url;
	},
	10,
	2
);

// Phòng khi redirect bị tắt tạm: không cho index domain CMS
add_filter(
	'wp_robots',
	function ( $robots ) {
		$robots['noindex']  = true;
		$robots['nofollow'] = true;
		return $robots;
	}
);
