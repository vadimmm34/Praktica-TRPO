<?php
/**
 * Plugin Name: Музей — беларуская версія (RU/BY)
 * Description: Пераключэнне моў сайта, беларускія пераклады інтэрфейсу, hreflang і агульныя стылі.
 * Version: 1.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/* ------------------------------------------------------------------ моўная база */

function museum_dict() {
	static $dict = null;
	if ( $dict === null ) {
		$dict = array();

		$file = __DIR__ . '/museum-lang-dict.php';
		if ( file_exists( $file ) ) {
			$dict = include $file;
		}

		$media = __DIR__ . '/museum-lang-media.php';
		if ( file_exists( $media ) ) {
			$dict = array_merge( $dict, include $media );
		}

		/* радкі, якія не належаць да Elementor-кантэнту */
		$dict = array_merge( $dict, array(
			'Главная'                                => 'Галоўная',
			'О музее'                                => 'Пра музей',
			'Меню в подвале'                         => 'Меню ў падвале',
			'Главное меню'                           => 'Галоўнае меню',
			'Краеведческий музей «Беларуская хатка»' => 'Краязнаўчы музей «Беларуская хатка»',
			'Запись на экскурсию'                    => 'Запіс на экскурсію',
		) );

		/* аднолькавыя пераклады не патрэбны — хай працуюць фрагменты */
		$dict = array_filter( $dict, function ( $be, $ru ) {
			return $be !== $ru;
		}, ARRAY_FILTER_USE_BOTH );
	}
	return $dict;
}

/** Фрагменты для радкоў, якіх няма ў слоўніку (у тым ліку HTML-уставок). */
function museum_fragments() {
	return array(
		'Виртуальная экскурсия — панорама 360° музея' => 'Віртуальная экскурсія — панарама 360° музея',
		'Если панорама не открылась'                   => 'Калі панарама не адкрылася',
		'откройте экскурсию в новом окне'              => 'адкрыйце экскурсію ў новым акне',
		'Карта: г. Гродно, ул. Фурсенко, 2'            => 'Карта: г. Гродна, вул. Фурсенка, 2',
		'Почебыт Ирина Ивановна'                       => 'Ірына Іванаўна Пачабыт',
		'руководитель музея'                           => 'кіраўнік музея',
		'Руководитель музея'                           => 'Кіраўнік музея',
		'Экспозиция'                                   => 'Экспазіцыя',
		'экспозиция'                                   => 'экспазіцыя',
		'музейного помещения'                          => 'музейнага пакоя',
		'музейном помещении'                           => 'музейным пакоі',
		'музейное помещение'                           => 'музейны пакой',
		'г. Гродно'                                    => 'г. Гродна',
		'ул. Фурсенко'                                 => 'вул. Фурсенка',
	);
}

function museum_lang() {
	static $lang = null;
	if ( null !== $lang ) {
		return $lang;
	}

	/* вызначаем па адрасе: гэта працуе ўжо на самым раннім этапе bootstrap,
	   калі галоўны запыт яшчэ не створаны */
	$path = isset( $_SERVER['REQUEST_URI'] ) ? (string) parse_url( $_SERVER['REQUEST_URI'], PHP_URL_PATH ) : '/';
	$home = (string) parse_url( home_url( '/' ), PHP_URL_PATH );
	$home = trim( $home, '/' );
	if ( '' !== $home && 0 === strpos( ltrim( $path, '/' ), $home ) ) {
		$path = substr( ltrim( $path, '/' ), strlen( $home ) );
	}
	$path = trim( $path, '/' );
	$is_be = ( 'be' === $path || 0 === strpos( $path, 'be/' ) );

	/* падстрахоўка: калі rewrite ужо вызначыў моўную зменную — верым ёй */
	if ( isset( $GLOBALS['wp_query'] ) && $GLOBALS['wp_query'] instanceof WP_Query && 'be' === get_query_var( 'museum_lang' ) ) {
		$is_be = true;
	}

	$lang = $is_be ? 'be' : 'ru';
	return $lang;
}

function museum_is_be() {
	return 'be' === museum_lang();
}

/* ---------------------------------------------------------------- адрасы */

function museum_internal_path( $url ) {
	$home = home_url( '/' );
	if ( 0 !== strpos( $url, $home ) ) {
		return null;
	}
	return ltrim( substr( $url, strlen( $home ) ), '/' );
}

/** Дадае /be/ да ўнутраных спасылак (акрамя службовых). */
function museum_link( $url ) {
	if ( ! museum_is_be() || ! is_string( $url ) || '' === $url ) {
		return $url;
	}
	$path = museum_internal_path( $url );
	if ( null === $path ) {
		return $url;
	}
	if ( preg_match( '#^(be/|wp-admin|wp-content|wp-includes|wp-json|wp-login|xmlrpc|feed|virtual/)#', $path ) ) {
		return $url;
	}
	if ( preg_match( '~^([?#])~', $path ) ) {
		return $url;
	}
	return home_url( '/be/' . $path );
}

/** Прыбірае /be/ (для рускай версіі і для hreflang). */
function museum_link_ru( $url ) {
	$home = home_url( '/' );
	return str_replace( $home . 'be/', $home, $url );
}

function museum_link_be( $url ) {
	$url  = museum_link_ru( $url );
	$path = museum_internal_path( $url );
	if ( null === $path ) {
		return $url;
	}
	if ( preg_match( '#^(wp-admin|wp-content|wp-json|wp-login|virtual/)#', $path ) ) {
		return $url;
	}
	return home_url( '/be/' . $path );
}

/* --------------------------------------------------------------- пераклад */

function museum_t( $text, $key = '' ) {
	if ( ! is_string( $text ) || '' === $text ) {
		return $text;
	}

	$dict = museum_dict();
	if ( isset( $dict[ $text ] ) ) {
		return $dict[ $text ];
	}

	if ( ! preg_match( '/[А-Яа-яЁёІіЎў]/u', $text ) ) {
		return $text;
	}

	foreach ( museum_fragments() as $from => $to ) {
		if ( false !== strpos( $text, $from ) ) {
			$text = str_replace( $from, $to, $text );
		}
	}

	return $text;
}

function museum_translate_settings( array $settings ) {
	foreach ( $settings as $k => &$v ) {
		if ( is_string( $v ) ) {
			if ( 'url' === $k || 'link' === $k ) {
				$v = museum_link( $v );
			} else {
				$v = museum_t( $v, $k );
			}
		} elseif ( is_array( $v ) ) {
			/* укладанні: link, image, repeater'ы — апрацоўваем рэкурсіўна,
			   каб унутры link.url таксама дадалося /be/ */
			$v = museum_translate_settings( $v );
		}
	}
	unset( $v );
	return $settings;
}

function museum_translate_nodes( array $nodes ) {
	foreach ( $nodes as &$node ) {
		if ( ! empty( $node['settings'] ) && is_array( $node['settings'] ) ) {
			$node['settings'] = museum_translate_settings( $node['settings'] );
		}
		if ( ! empty( $node['elements'] ) && is_array( $node['elements'] ) ) {
			$node['elements'] = museum_translate_nodes( $node['elements'] );
		}
	}
	unset( $node );
	return $nodes;
}

/* ------------------------------------------------------------ моўныя адрасы */

add_action( 'init', function () {
	add_rewrite_rule( '^be/?$', 'index.php?pagename=glavnaya&museum_lang=be', 'top' );
	add_rewrite_rule( '^be/(.+?)/?$', 'index.php?pagename=$matches[1]&museum_lang=be', 'top' );
	if ( '3' !== get_option( 'museum_lang_rules' ) ) {
		flush_rewrite_rules( false );
		update_option( 'museum_lang_rules', '3' );
	}
} );

add_filter( 'query_vars', function ( $vars ) {
	$vars[] = 'museum_lang';
	return $vars;
} );

/* не дазваляем WP перакідаць /be/... на рускія адрасы */
add_filter( 'redirect_canonical', function ( $redirect, $requested ) {
	return museum_is_be() ? false : $redirect;
}, 10, 2 );

/* ---------------------------------------------------------- пераклад змесціва */

add_filter( 'elementor/frontend/builder_content_data', function ( $data, $post_id ) {
	if ( ! museum_is_be() || ! is_array( $data ) ) {
		return $data;
	}
	return museum_translate_nodes( $data );
}, 20, 2 );

add_filter( 'wp_nav_menu_objects', function ( $items ) {
	if ( ! museum_is_be() ) {
		return $items;
	}
	foreach ( $items as $item ) {
		$item->title = museum_t( $item->title );
		$item->url   = museum_link( $item->url );
	}
	return $items;
} );

add_filter( 'document_title_parts', function ( $parts ) {
	if ( ! museum_is_be() ) {
		return $parts;
	}
	foreach ( $parts as $k => $v ) {
		$parts[ $k ] = museum_t( $v );
	}
	return $parts;
} );

add_filter( 'language_attributes', function ( $output ) {
	return museum_is_be() ? 'lang="be"' : $output;
} );

/* асобныя радкі ядра WordPress/RU-перакладу */
add_filter( 'gettext', function ( $translated, $text, $domain ) {
	if ( ! museum_is_be() ) {
		return $translated;
	}
	$map = array(
		'Перейти к основному содержимому' => 'Перайсці да асноўнага змесціва',
		'Переключатель меню'              => 'Пераключальнік меню',
		'Читать далее'                    => 'Чытаць далей',
		'Поиск'                           => 'Пошук',
		'Меню'                            => 'Меню',
	);
	return isset( $map[ $translated ] ) ? $map[ $translated ] : $translated;
}, 10, 3 );

add_filter( 'the_title', function ( $title, $id = 0 ) {
	if ( ! museum_is_be() || is_admin() ) {
		return $title;
	}
	return museum_t( $title );
}, 10, 2 );

add_filter( 'wp_get_attachment_image_attributes', function ( $attr ) {
	if ( museum_is_be() && ! empty( $attr['alt'] ) ) {
		$attr['alt'] = museum_t( $attr['alt'] );
	}
	return $attr;
} );

/* подпісы ў лайтбоксе галерэі бяруцца з назвы файла напрамую */
add_filter( 'elementor/frontend/the_content', function ( $content ) {
	if ( ! museum_is_be() || ! is_string( $content ) || '' === $content ) {
		return $content;
	}
	return preg_replace_callback( '/data-elementor-lightbox-title="([^"]*)"/u', function ( $m ) {
		$title = html_entity_decode( $m[1], ENT_QUOTES, 'UTF-8' );
		return 'data-elementor-lightbox-title="' . esc_attr( museum_t( $title ) ) . '"';
	}, $content );
} );

/* -------------------------------------------------------------- hreflang */

add_action( 'wp_head', function () {
	$ru = is_singular() ? get_permalink() : home_url( '/' );
	if ( is_front_page() && ! museum_is_be() ) {
		$ru = home_url( '/' );
	}
	$ru = museum_link_ru( $ru );
	$be = museum_link_be( $ru );

	echo "\n<link rel=\"alternate\" hreflang=\"ru\" href=\"" . esc_url( $ru ) . "\" />\n";
	echo "<link rel=\"alternate\" hreflang=\"be\" href=\"" . esc_url( $be ) . "\" />\n";
	echo "<link rel=\"alternate\" hreflang=\"x-default\" href=\"" . esc_url( $ru ) . "\" />\n";
}, 2 );

/* canonical для беларускіх старонак — на саміх сябе, а не на рускую версію */
add_filter( 'get_canonical_url', function ( $url ) {
	return museum_is_be() ? museum_link_be( $url ) : $url;
} );

/* ------------------------------------------------- пераключальнік мовы */

add_shortcode( 'museum_lang', function () {
	$base = is_singular() ? get_permalink() : home_url( '/' );
	if ( is_front_page() ) {
		$base = home_url( '/' );
	}
	$ru = museum_link_ru( $base );
	$be = museum_link_be( $ru );
	$is_be = museum_is_be();

	$out  = '<div class="museum-lang">';
	$out .= '<a href="' . esc_url( $ru ) . '" class="' . ( $is_be ? '' : 'is-active' ) . '" hreflang="ru" title="Русский язык"' . ( $is_be ? '' : ' aria-current="true"' ) . '>RU</a>';
	$out .= '<span class="museum-lang__sep">/</span>';
	$out .= '<a href="' . esc_url( $be ) . '" class="' . ( $is_be ? 'is-active' : '' ) . '" hreflang="be" title="Беларуская мова"' . ( $is_be ? ' aria-current="true"' : '' ) . '>BY</a>';
	$out .= '</div>';

	return $out;
} );

/* --------------------------------------------------------------- стылі */

add_action( 'wp_head', function () {
	?>
	<style id="museum-lang-css">
		.museum-lang{display:flex;justify-content:flex-end;align-items:center;gap:4px;margin:0 0 6px;font-family:Inter,sans-serif;font-size:12px;font-weight:600;letter-spacing:1.6px;line-height:1;text-transform:uppercase}
		.museum-lang a{color:#8A7F6D;text-decoration:none;padding:3px 2px;border-bottom:2px solid transparent}
		.museum-lang a:hover{color:#8B2E39}
		.museum-lang a.is-active{color:#8B2E39;border-bottom-color:#C6A15B}
		.museum-lang__sep{color:#C6A15B}
		/* карточки контактов — одинаковая высота и ровный центр */
		.museum-contacts-grid .elementor-widget-icon-box{height:100%;display:flex}
		.museum-contacts-grid .elementor-widget-icon-box>.elementor-widget-container{width:100%}
		.museum-contacts-grid .elementor-widget-icon-box .elementor-icon-box-wrapper{width:100%;height:100%;display:flex;flex-direction:column;justify-content:center}
		/* счётчики: число не должно переноситься на две строки */
		.elementor-widget-counter .elementor-counter-number-wrapper{white-space:nowrap}
		@media (max-width:1100px){.elementor-widget-counter .elementor-counter .elementor-counter-number-wrapper{font-size:52px}}
		@media (max-width:767px){.elementor-widget-counter .elementor-counter .elementor-counter-number-wrapper{font-size:40px}}
		@media (max-width:1100px){
			.elementor-section-boxed > .elementor-container{padding-left:18px;padding-right:18px;box-sizing:border-box}
			.ehf-header .elementor-section-boxed > .elementor-container{padding-left:12px;padding-right:12px}
		}
		@media (max-width:767px){
			.museum-lang{justify-content:center;margin-bottom:10px}
			.elementor-section-boxed > .elementor-container{padding-left:14px;padding-right:14px}
		}
	</style>
	<?php
}, 3 );
