<?php
/**
 * Plugin Name: Музей — жывая шапка і анімацыі (UX)
 * Description: Ліпкая шапка сайта, ціхія анімацыі кнопак, картак і фота (hover-эфекты), цені і падсветка.
 * Version: 1.0
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

add_action( 'wp_head', function () {
	?>
	<style id="museum-ux-css">
		/* ---------- Ліпкая шапка ---------- */
		body.ehf-header #masthead {
			position: sticky !important;
			top: 0;
			z-index: 990;
			transition: box-shadow .3s ease;
		}
		body.admin-bar.ehf-header #masthead { top: 32px; }
		@media screen and (max-width: 782px) {
			body.admin-bar.ehf-header #masthead { top: 46px; }
		}
		@media screen and (max-width: 600px) {
			body.admin-bar.ehf-header #masthead { top: 0; }
		}
		body.ehf-header #masthead.museum-header-stuck {
			box-shadow: 0 10px 30px rgba(43, 39, 36, .13);
		}
		html { scroll-padding-top: 140px; }

		/* ---------- Фота: цень, падсветка і лёгкае набліжэнне ---------- */
		.elementor-widget-image .elementor-widget-container {
			border-radius: 8px;
			box-shadow: 0 10px 26px rgba(43, 39, 36, .14), 0 2px 6px rgba(43, 39, 36, .08);
			transition: transform .45s cubic-bezier(.22, .68, .26, 1), box-shadow .45s ease;
		}
		.elementor-widget-image .elementor-widget-container > * {
			border-radius: inherit;
		}
		.elementor-widget-image .elementor-widget-container a,
		.elementor-widget-image .elementor-widget-container figure {
			display: block;
			overflow: hidden;
			border-radius: inherit;
		}
		.elementor-widget-image img {
			display: block;
			transition: transform .6s cubic-bezier(.22, .68, .26, 1), filter .6s ease;
		}
		.elementor-widget-image:hover .elementor-widget-container {
			transform: translateY(-3px);
			box-shadow: 0 18px 40px rgba(43, 39, 36, .20), 0 0 0 3px rgba(198, 161, 91, .22);
		}
		.elementor-widget-image:hover img {
			transform: scale(1.045);
			filter: brightness(1.06) saturate(1.04);
		}

		/* Карткі з фота (image-box) */
		.elementor-widget-image-box .elementor-image-box-wrapper {
			transition: transform .4s cubic-bezier(.22, .68, .26, 1);
		}
		.elementor-widget-image-box .elementor-image-box-img {
			overflow: hidden;
			border-radius: 8px;
			box-shadow: 0 8px 22px rgba(43, 39, 36, .12);
			transition: box-shadow .45s ease;
		}
		.elementor-widget-image-box .elementor-image-box-img img {
			transition: transform .6s cubic-bezier(.22, .68, .26, 1), filter .6s ease;
		}
		.elementor-widget-image-box:hover .elementor-image-box-wrapper {
			transform: translateY(-4px);
		}
		.elementor-widget-image-box:hover .elementor-image-box-img {
			box-shadow: 0 18px 36px rgba(43, 39, 36, .22), 0 0 0 3px rgba(198, 161, 91, .24);
		}
		.elementor-widget-image-box:hover .elementor-image-box-img img {
			transform: scale(1.055);
			filter: brightness(1.06) saturate(1.04);
		}
		.elementor-widget-image-box:hover .elementor-image-box-title {
			color: #8B2E39;
		}
		.elementor-widget-image-box .elementor-image-box-title {
			transition: color .3s ease;
		}

		/* Фотагалерэя */
		.elementor-widget-image-gallery .gallery-icon {
			overflow: hidden;
			border-radius: 8px;
			background: #fff;
			box-shadow: 0 8px 22px rgba(43, 39, 36, .12);
			transition: transform .45s cubic-bezier(.22, .68, .26, 1), box-shadow .45s ease;
		}
		.elementor-widget-image-gallery .gallery-icon img {
			display: block;
			transition: transform .6s cubic-bezier(.22, .68, .26, 1), filter .6s ease;
		}
		/* Ніжні рад галерэі на галоўнай — роўныя карткі 4:3 (пропорцыя як у суседніх фота) */
		.elementor-element-2f810bb .gallery-item:nth-child(n+5) img {
			width: 100%;
			height: auto;
			aspect-ratio: 4 / 3;
			object-fit: cover;
			object-position: center;
		}
		.elementor-widget-image-gallery .gallery-item:hover .gallery-icon {
			transform: translateY(-4px);
			box-shadow: 0 18px 36px rgba(43, 39, 36, .22), 0 0 0 3px rgba(198, 161, 91, .24);
		}
		.elementor-widget-image-gallery .gallery-item:hover .gallery-icon img {
			transform: scale(1.06);
			filter: brightness(1.06) saturate(1.04);
		}

		/* Фота ў тэкставых і HTML-блоках */
		.elementor-widget-text-editor img,
		.elementor-widget-html img {
			border-radius: 8px;
			box-shadow: 0 8px 22px rgba(43, 39, 36, .12);
			transition: transform .45s ease, box-shadow .45s ease, filter .45s ease;
		}
		.elementor-widget-text-editor img:hover,
		.elementor-widget-html img:hover {
			transform: translateY(-3px) scale(1.015);
			box-shadow: 0 18px 36px rgba(43, 39, 36, .20);
			filter: brightness(1.06) saturate(1.04);
		}

		/* ---------- Кнопкі ---------- */
		.elementor-button {
			transition: transform .28s cubic-bezier(.2, .7, .2, 1), box-shadow .28s ease, background-color .28s ease, color .28s ease, filter .28s ease;
		}
		.elementor-button:hover,
		.elementor-button:focus-visible {
			transform: translateY(-2px);
			box-shadow: 0 10px 22px rgba(139, 46, 57, .28), 0 3px 8px rgba(43, 39, 36, .12);
			filter: brightness(1.04);
		}
		.elementor-button:active {
			transform: translateY(0);
			box-shadow: 0 4px 10px rgba(43, 39, 36, .18);
		}
		.elementor-button .elementor-button-icon,
		.elementor-button .elementor-button-icon svg,
		.elementor-button .elementor-button-icon i {
			transition: transform .3s ease;
		}
		.elementor-button:hover .elementor-button-icon svg,
		.elementor-button:hover .elementor-button-icon i {
			transform: translateX(3px);
		}

		/* ---------- Карткі з іконкамі ---------- */
		.elementor-widget-icon-box {
			transition: transform .38s cubic-bezier(.22, .68, .26, 1), box-shadow .38s ease;
		}
		.elementor-widget-icon-box:hover {
			transform: translateY(-4px);
			box-shadow: 0 16px 32px rgba(43, 39, 36, .11);
		}
		.elementor-widget-icon-box .elementor-icon {
			transition: transform .35s ease;
		}
		.elementor-widget-icon-box:hover .elementor-icon {
			transform: translateY(-2px) scale(1.08);
		}

		/* ---------- Меню і спасылкі ---------- */
		.hfe-nav-menu a.hfe-menu-item,
		.hfe-nav-menu a.hfe-sub-menu-item,
		.hfe-nav-menu .hfe-menu-toggle {
			transition: color .25s ease, opacity .25s ease;
		}
		.hfe-nav-menu > li > a.hfe-menu-item:hover,
		.hfe-nav-menu > li > .hfe-has-submenu-container > a.hfe-menu-item:hover,
		.hfe-nav-menu .hfe-sub-menu-item:hover {
			color: #8B2E39;
		}
		.museum-lang a {
			transition: color .25s ease, border-color .25s ease;
		}
		.elementor-widget-text-editor a {
			transition: color .25s ease, opacity .25s ease;
		}
		.elementor-widget-text-editor a:hover {
			color: #8B2E39;
		}

		/* Прыбіраем рух для тых, хто адключае анімацыі */
		@media (prefers-reduced-motion: reduce) {
			body.ehf-header #masthead,
			.elementor-widget-image .elementor-widget-container,
			.elementor-widget-image img,
			.elementor-widget-image-box .elementor-image-box-wrapper,
			.elementor-widget-image-box .elementor-image-box-img,
			.elementor-widget-image-box .elementor-image-box-img img,
			.elementor-widget-image-gallery .gallery-icon,
			.elementor-widget-image-gallery .gallery-icon img,
			.elementor-widget-text-editor img,
			.elementor-widget-html img,
			.elementor-button,
			.elementor-button .elementor-button-icon,
			.elementor-button .elementor-button-icon svg,
			.elementor-button .elementor-button-icon i,
			.elementor-widget-icon-box,
			.elementor-widget-icon-box .elementor-icon {
				transition: none !important;
				animation: none !important;
			}
			.elementor-widget-image:hover .elementor-widget-container,
			.elementor-widget-image:hover img,
			.elementor-widget-image-box:hover .elementor-image-box-wrapper,
			.elementor-widget-image-box:hover .elementor-image-box-img img,
			.elementor-widget-image-gallery .gallery-item:hover .gallery-icon,
			.elementor-widget-image-gallery .gallery-item:hover .gallery-icon img,
			.elementor-widget-text-editor img:hover,
			.elementor-widget-html img:hover,
			.elementor-button:hover,
			.elementor-button:focus-visible,
			.elementor-button:hover .elementor-button-icon svg,
			.elementor-button:hover .elementor-button-icon i,
			.elementor-widget-icon-box:hover,
			.elementor-widget-icon-box:hover .elementor-icon {
				transform: none !important;
			}
		}
	</style>
	<?php
}, 100 );

add_action( 'wp_footer', function () {
	?>
	<script id="museum-ux-js">
	(function () {
		var header = document.getElementById('masthead');
		if (!header) { return; }
		var ticking = false;
		function updateHeader() {
			ticking = false;
			var y = window.pageYOffset || document.documentElement.scrollTop || 0;
			header.classList.toggle('museum-header-stuck', y > 8);
		}
		window.addEventListener('scroll', function () {
			if (!ticking) {
				ticking = true;
				window.requestAnimationFrame(updateHeader);
			}
		}, { passive: true });
		updateHeader();
	})();
	</script>
	<?php
}, 100 );
