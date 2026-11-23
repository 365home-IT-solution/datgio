<?php
/**
 * Redirect quản lý trong WordPress → Next.js.
 *
 * GET /wp-json/nextjs/v1/redirects         Danh sách redirect khớp chính xác (dùng lúc build Next.js)
 * GET /wp-json/nextjs/v1/resolve?path=/x/   Tìm đích cho một URL không tồn tại (dùng lúc chạy)
 *
 * Nguồn: Yoast SEO Premium, Rank Math, plugin Redirection, slug cũ của bài (`_wp_old_slug`),
 * và bài có cùng slug khi cấu trúc permalink thay đổi.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

const NEXTJS_REDIRECTS_TRANSIENT = 'nextjs_redirects';

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'nextjs/v1',
			'/redirects',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'permission_callback' => '__return_true',
				'callback'            => function () {
					return rest_ensure_response( nextjs_collect_redirects() );
				},
			)
		);
		register_rest_route(
			'nextjs/v1',
			'/resolve',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'permission_callback' => '__return_true',
				'args'                => array(
					'path' => array(
						'required'          => true,
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
				'callback'            => 'nextjs_rest_resolve',
			)
		);
	}
);

function nextjs_table_exists( $table ) {
	global $wpdb;
	$suppress = $wpdb->suppress_errors( true );
	$found    = $wpdb->get_var( $wpdb->prepare( 'SHOW TABLES LIKE %s', $table ) );
	$wpdb->suppress_errors( $suppress );
	return $found === $table;
}

/**
 * Thêm một redirect đã chuẩn hoá vào danh sách.
 */
function nextjs_push_redirect( array &$items, $source, $destination, $status, $origin ) {
	$source = nextjs_normalize_path( nextjs_relative_path( (string) $source ) );
	if ( '/' === $source ) {
		return;
	}
	$status = (int) $status;
	if ( ! in_array( $status, array( 301, 302, 307, 308, 410, 451 ), true ) ) {
		$status = 301;
	}
	$items[ strtolower( $source ) ] = array(
		'source'      => $source,
		// Đường dẫn tương đối hoặc URL tuyệt đối; null với 410/451 (nội dung đã xoá)
		'destination' => $status >= 400 ? null : (string) $destination,
		'status'      => $status,
		'origin'      => $origin,
	);
}

/**
 * Gom redirect khớp chính xác từ các plugin (bỏ regex). Cache 5 phút.
 */
function nextjs_collect_redirects() {
	$cached = get_transient( NEXTJS_REDIRECTS_TRANSIENT );
	if ( is_array( $cached ) ) {
		return $cached;
	}

	global $wpdb;
	$items = array();
	$limit = 5000;

	// Yoast SEO Premium
	$yoast = get_option( 'wpseo-premium-redirects-base', array() );
	if ( is_array( $yoast ) ) {
		foreach ( $yoast as $r ) {
			if ( isset( $r['origin'], $r['type'] ) && ( ! isset( $r['format'] ) || 'plain' === $r['format'] ) ) {
				nextjs_push_redirect( $items, $r['origin'], isset( $r['url'] ) ? $r['url'] : '', $r['type'], 'yoast' );
			}
		}
	}

	// Rank Math
	$table = $wpdb->prefix . 'rank_math_redirections';
	if ( nextjs_table_exists( $table ) ) {
		$rows = $wpdb->get_results( "SELECT sources, url_to, header_code FROM {$table} WHERE status = 'active' LIMIT {$limit}" ); // phpcs:ignore WordPress.DB.PreparedSQL
		foreach ( (array) $rows as $row ) {
			foreach ( (array) maybe_unserialize( $row->sources ) as $source ) {
				if ( isset( $source['pattern'], $source['comparison'] ) && 'exact' === $source['comparison'] ) {
					nextjs_push_redirect( $items, $source['pattern'], $row->url_to, $row->header_code, 'rankmath' );
				}
			}
		}
	}

	// Plugin Redirection
	$table = $wpdb->prefix . 'redirection_items';
	if ( nextjs_table_exists( $table ) ) {
		$rows = $wpdb->get_results( "SELECT url, action_data, action_code FROM {$table} WHERE status = 'enabled' AND regex = 0 AND action_type = 'url' AND match_type = 'url' LIMIT {$limit}" ); // phpcs:ignore WordPress.DB.PreparedSQL
		foreach ( (array) $rows as $row ) {
			nextjs_push_redirect( $items, $row->url, $row->action_data, $row->action_code, 'redirection' );
		}
	}

	// Slug cũ của bài (WordPress lưu `_wp_old_slug` khi đổi slug bài đã đăng).
	// Không ghi đè redirect khai báo tay trong plugin.
	$rows = $wpdb->get_results(
		"SELECT pm.post_id, pm.meta_value AS old_slug FROM {$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE pm.meta_key = '_wp_old_slug' AND p.post_status = 'publish' AND p.post_type = 'post' ORDER BY pm.meta_id DESC LIMIT {$limit}" // phpcs:ignore WordPress.DB.PreparedSQL
	);
	foreach ( (array) $rows as $row ) {
		$post = get_post( (int) $row->post_id );
		if ( ! $post || $post->post_name === $row->old_slug ) {
			continue;
		}
		$new_path = nextjs_normalize_path( nextjs_relative_path( get_permalink( $post ) ) );
		$old_path = str_replace( '/' . $post->post_name . '/', '/' . $row->old_slug . '/', $new_path );
		if ( $old_path !== $new_path && ! isset( $items[ strtolower( $old_path ) ] ) ) {
			nextjs_push_redirect( $items, $old_path, $new_path, 301, 'old-slug' );
		}
	}

	$items = array_values( apply_filters( 'nextjs_redirects', $items ) );
	set_transient( NEXTJS_REDIRECTS_TRANSIENT, $items, 5 * MINUTE_IN_SECONDS );
	return $items;
}

/**
 * Tìm đích cho đường dẫn không tồn tại.
 */
function nextjs_rest_resolve( WP_REST_Request $request ) {
	$path = nextjs_normalize_path( $request->get_param( 'path' ) );

	// 1) Redirect khai báo trong plugin
	foreach ( nextjs_collect_redirects() as $r ) {
		if ( 0 === strcasecmp( $r['source'], $path ) ) {
			return rest_ensure_response( $r );
		}
	}

	$segments = array_values( array_filter( explode( '/', $path ) ) );
	$slug     = sanitize_title( (string) end( $segments ) );
	if ( '' === $slug ) {
		return new WP_Error( 'not_found', 'Không có redirect', array( 'status' => 404 ) );
	}

	// 2) Slug cũ của bài viết (WordPress tự lưu khi đổi slug bài đã đăng)
	global $wpdb;
	$post_id = (int) $wpdb->get_var(
		$wpdb->prepare(
			"SELECT pm.post_id FROM {$wpdb->postmeta} pm INNER JOIN {$wpdb->posts} p ON p.ID = pm.post_id WHERE pm.meta_key = '_wp_old_slug' AND pm.meta_value = %s AND p.post_status = 'publish' ORDER BY pm.meta_id DESC LIMIT 1",
			$slug
		)
	);

	// 3) Bài cùng slug ở URL khác (vd đổi cấu trúc permalink /2024/05/slug/ → /blog/slug/)
	if ( ! $post_id ) {
		$post    = get_page_by_path( $slug, OBJECT, 'post' );
		$post_id = ( $post && 'publish' === $post->post_status ) ? (int) $post->ID : 0;
	}

	if ( $post_id ) {
		$target = get_permalink( $post_id );
		if ( $target && nextjs_normalize_path( nextjs_relative_path( $target ) ) !== $path ) {
			return rest_ensure_response(
				array(
					'source'      => $path,
					'destination' => $target,
					'status'      => 301,
					'origin'      => 'wordpress',
				)
			);
		}
	}

	return new WP_Error( 'not_found', 'Không có redirect', array( 'status' => 404 ) );
}

/**
 * Xoá cache redirect khi plugin lưu thay đổi.
 */
function nextjs_flush_redirects_cache() {
	delete_transient( NEXTJS_REDIRECTS_TRANSIENT );
}
foreach ( array( 'update_option_wpseo-premium-redirects-base', 'add_option_wpseo-premium-redirects-base', 'rank_math/redirection/saved', 'redirection_redirect_updated', 'redirection_redirect_deleted' ) as $nextjs_hook ) {
	add_action( $nextjs_hook, 'nextjs_flush_redirects_cache' );
}
unset( $nextjs_hook );

// Đổi slug bài đã đăng → danh sách redirect (slug cũ) thay đổi
add_action(
	'post_updated',
	function ( $post_id, $post_after, $post_before ) {
		if ( $post_after->post_name !== $post_before->post_name ) {
			nextjs_flush_redirects_cache();
		}
	},
	5,
	3
);
