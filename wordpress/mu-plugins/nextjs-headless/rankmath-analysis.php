<?php
/**
 * Cho Rank Math chấm điểm SEO trang Next.js.
 *
 * Mặc định Rank Math chỉ phân tích nội dung trong trình soạn thảo WordPress, mà "SEO trang"
 * không có nội dung (trang do Next.js dựng). Module này:
 *
 * 1. GET /wp-json/nextjs/v1/page-content?path=/san-pham/ (chỉ người có quyền edit_pages):
 *    tải trang Next.js thật và trả về HTML phần nội dung chính.
 * 2. Ở màn hình sửa "SEO trang": đưa HTML đó vào bộ chấm điểm Rank Math qua filter JS
 *    `rank_math_content` (cách Rank Math tự tích hợp ACF) và chấm lại.
 * 3. Công cụ SEO Analyzer của Rank Math phân tích domain Next.js thay vì domain CMS.
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( ! defined( 'NEXTJS_URL' ) ) {
	return;
}

add_action(
	'rest_api_init',
	function () {
		register_rest_route(
			'nextjs/v1',
			'/page-content',
			array(
				'methods'             => WP_REST_Server::READABLE,
				'permission_callback' => function () {
					return current_user_can( 'edit_pages' );
				},
				'args'                => array(
					'path' => array(
						'required'          => true,
						'sanitize_callback' => 'sanitize_text_field',
					),
				),
				'callback'            => 'nextjs_rest_page_content',
			)
		);
	}
);

/**
 * HTML phần nội dung chính của một trang Next.js (bỏ header, footer, script, style).
 */
function nextjs_rest_page_content( WP_REST_Request $request ) {
	$path = nextjs_normalize_path( $request->get_param( 'path' ) );
	$url  = untrailingslashit( NEXTJS_URL ) . $path;

	$response = wp_remote_get(
		$url,
		array(
			'timeout'     => 20,
			'redirection' => 3,
			'headers'     => array( 'Accept' => 'text/html' ),
		)
	);
	if ( is_wp_error( $response ) ) {
		return new WP_Error( 'nextjs_unreachable', 'Không tải được trang Next.js: ' . $response->get_error_message(), array( 'status' => 502 ) );
	}

	$status = (int) wp_remote_retrieve_response_code( $response );
	$html   = (string) wp_remote_retrieve_body( $response );
	if ( $status >= 400 || '' === $html ) {
		return new WP_Error( 'nextjs_page_missing', sprintf( 'Trang %s trả về HTTP %d.', $url, $status ), array( 'status' => 404 ) );
	}

	// Bỏ phần không phải nội dung
	$html = preg_replace( '#<(script|style|noscript|template)\b[^>]*>.*?</\1>#is', '', $html );

	$content = '';
	if ( preg_match( '#<main\b[^>]*>(.*)</main>#is', $html, $m ) ) {
		$content = $m[1];
	}
	// Nội dung stream sau (Suspense) nằm trong <div hidden id="S:..."> cuối body
	if ( preg_match_all( '#<div hidden id="S:\d+">(.*?)</div>(?=<div hidden id="S:|</body>|$)#is', $html, $streamed ) ) {
		$content .= implode( "\n", $streamed[1] );
	}
	if ( '' === trim( wp_strip_all_tags( $content ) ) && preg_match( '#<body\b[^>]*>(.*)</body>#is', $html, $m ) ) {
		$content = preg_replace( '#<(header|footer|nav)\b[^>]*>.*?</\1>#is', '', $m[1] );
	}

	// Link tương đối → tuyệt đối để Rank Math phân loại link nội bộ / ngoài
	$content = preg_replace( '#(href|src)="/(?!/)#i', '$1="' . untrailingslashit( NEXTJS_URL ) . '/', $content );

	return rest_ensure_response(
		array(
			'url'   => $url,
			'html'  => trim( $content ),
			'words' => nextjs_word_count( $content ),
		)
	);
}

/**
 * Script ở màn hình sửa "SEO trang".
 */
add_action(
	'admin_enqueue_scripts',
	function ( $hook ) {
		$screen = get_current_screen();
		if ( ! $screen || NEXTJS_SEO_PAGE_TYPE !== $screen->post_type || ! in_array( $hook, array( 'post.php', 'post-new.php' ), true ) ) {
			return;
		}
		wp_register_script( 'nextjs-rankmath-analysis', '', array( 'wp-hooks', 'wp-api-fetch' ), NEXTJS_HEADLESS_VERSION, true );
		wp_enqueue_script( 'nextjs-rankmath-analysis' );
		wp_add_inline_script( 'nextjs-rankmath-analysis', nextjs_rankmath_analysis_js() );
	}
);

function nextjs_rankmath_analysis_js() {
	return <<<'JS'
( function () {
	var pageHtml = '';
	var input = document.querySelector( 'input[name="nextjs_path"]' );
	var box = document.getElementById( 'nextjs_seo_page_path' );
	var status = document.createElement( 'p' );
	status.className = 'description';
	var button = document.createElement( 'button' );
	button.type = 'button';
	button.className = 'button';
	button.textContent = 'Tải lại nội dung trang để chấm điểm';
	if ( box ) {
		var inside = box.querySelector( '.inside' ) || box;
		inside.appendChild( status );
		inside.appendChild( button );
	}

	// Rank Math chấm điểm trên nội dung trả về từ filter này
	wp.hooks.addFilter( 'rank_math_content', 'nextjs-headless', function ( content ) {
		return ( content || '' ) + pageHtml;
	} );

	function refresh() {
		if ( window.rankMathEditor && typeof window.rankMathEditor.refresh === 'function' ) {
			window.rankMathEditor.refresh( 'content' );
		}
	}

	function load() {
		var path = input && input.value.trim();
		if ( ! path ) {
			status.textContent = 'Nhập đường dẫn và lưu để Rank Math chấm điểm nội dung trang Next.js.';
			return;
		}
		status.textContent = 'Đang tải nội dung trang ' + path + '…';
		wp.apiFetch( { path: '/nextjs/v1/page-content?path=' + encodeURIComponent( path ) } )
			.then( function ( res ) {
				pageHtml = res.html || '';
				status.textContent = 'Rank Math đang chấm điểm nội dung thật của ' + res.url + ' (' + res.words + ' từ).';
				refresh();
			} )
			.catch( function ( err ) {
				pageHtml = '';
				status.textContent = 'Không lấy được nội dung trang: ' + ( err && err.message ? err.message : 'lỗi không rõ' );
				refresh();
			} );
	}

	button.addEventListener( 'click', load );
	if ( input ) {
		input.addEventListener( 'change', load );
	}
	// Chờ Rank Math khởi tạo xong
	window.addEventListener( 'load', function () {
		setTimeout( load, 500 );
	} );
} )();
JS;
}

/**
 * SEO Analyzer của Rank Math (Rank Math → SEO Analysis): phân tích domain Next.js.
 * Rank Math gửi URL cho máy chủ rankmath.com quét, nên chỉ hoạt động khi website đã public.
 */
add_action(
	'rank_math/seo_analysis/after_set_url',
	function ( $analyzer ) {
		$home = untrailingslashit( home_url() );
		if ( isset( $analyzer->analyse_url ) && 0 === strpos( (string) $analyzer->analyse_url, $home ) ) {
			$analyzer->analyse_url = untrailingslashit( NEXTJS_URL ) . substr( (string) $analyzer->analyse_url, strlen( $home ) );
		}
	}
);
add_filter(
	'rank_math/analysis/is_allowed_url',
	function ( $allowed, $url ) {
		return $allowed || 0 === strpos( (string) $url, untrailingslashit( NEXTJS_URL ) );
	},
	10,
	2
);
