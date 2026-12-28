import React, { useState, useEffect, useLayoutEffect, useRef, createContext, useContext } from 'react';
import { motion, AnimatePresence, animate, useMotionValue, useSpring, useScroll, useTransform, useInView, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, ArrowUpRight, Play, X, Menu, Instagram, Mail,
  Twitter, Linkedin, CheckCircle2, ChevronLeft,
  Star, Quote, Layers, ChevronRight, UserRound, ChevronsDown
} from 'lucide-react';
import { createPortal } from 'react-dom';
import {
  SITE, ABOUT_CMS, PROJECTS, CATEGORIES, MOTION_PROJECTS, TESTIMONIALS, TEAM,
  resolveVideo, resolveHeroMedia, resolveProjectMedia, detectMediaType, getSlides, opensAsSlides, cardRatioOf
} from './content/loadContent.js';

// --- PAGE WIDTH ---
// Everything lines up on one content width, --page in src/index.css: 1280px on laptops,
// growing with the screen on big monitors. Boxes that carry their own side padding use
// max-w-page-pad; boxes inside a padded section use max-w-page.

// --- THEME ---
// Hero darkening: 0 = no darkening at all, 1 = solid black at the bottom.
// This is the opacity at the BOTTOM of the hero section; it always fades
// to fully transparent at the top, regardless of this number.
const HERO_DARKEN_BOTTOM = 0.5;

// Brand ticker logos: rendered as grey silhouettes regardless of the
// original logo's color (via CSS grayscale), at this opacity (0 to 1).
const TICKER_LOGO_OPACITY = 0.4; // no longer used: ticker logos now show in full colour

// Edge fade for moving strips. It sits on a box that is the same width as the
// site's content (max-w-page-pad + px-6), so the fade lines up with the titles
// and cards instead of the screen edges. Works on any background (colour or image).
const FADE_MASK = {
  WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 12%, #000 88%, transparent 100%)',
  maskImage: 'linear-gradient(to right, transparent 0%, #000 12%, #000 88%, transparent 100%)',
};

const THEME = {
  gradient: 'bg-gradient-to-r from-[#7519A2] via-[#FC6737] to-[#FCB338]',
  gradientText: 'bg-clip-text text-transparent bg-gradient-to-r from-[#7519A2] via-[#FC6737] to-[#FCB338]',
};

// =========================================================================
// COLOR CONTROL PANEL
// Every background, accent, and gradient color in the site, grouped by
// section, so each can be changed independently — editing one value here
// never affects any other, even where two things currently look the same.
// (Plain white/black body text and its opacity variants, like text-white/60,
// are left as Tailwind classes — those are just readability tints for
// secondary copy, not distinct brand colors.)
// =========================================================================
const COLORS = {
  // Global / shared across the whole site
  pageBackground: '#050505',
  textSelectionBackground: '#3284EF',

  // Logo fallback letter-mark (only used if no logo image is uploaded)
  logoLetterHover: '#3284EF',

  // Primary button (used across Hero, About, etc.)
  primaryButtonBg: '#3284EF',
  primaryButtonHoverBg: '#ffffff',

  // Nav bar
  navScrolledBg: 'rgba(0,0,0,0.8)',
  navLinkActive: '#3284EF',
  navCtaBg: '#ffffff',
  navCtaHoverBg: '#3284EF',
  navMobileMenuBg: '#000000',

  // Brand ticker strip
  tickerBg: '#050505',

  // Video lightbox modal (opened from any play button site-wide)
  lightboxBg: '#111111',

  // Work / Selected Work section
  workHeadingGradientFrom: '#7519A2',
  workHeadingGradientVia: '#FC6737',
  workHeadingGradientTo: '#FCB338',
  workFilterActiveBg: '#ffffff',
  workFilterInactiveBg: '#111111',
  workFilterInactiveHoverBg: '#222222',
  projectCardBg: '#111111',
  motionVideoCardBg: '#111111',
  motionVideoCardHoverBorder: '#3284EF',

  // Our Process section
  processSectionBg: '#0a0a0a',
  processCardBg: '#111111',
  processCardHoverBorder: '#3284EF',

  // Pushing Boundaries stats section
  boundariesSectionBg: '#000000',
  boundariesStatNumber: '#3284EF',

  // Client testimonials marquee
  testimonialsSectionBg: '#3284EF',
  reviewStar: '#F5B800', // gold stars on review cards

  // About page
  aboutPageBg: '#000000',
  aboutHeroSectionBg: '#0a0a0a',
  founderSectionLabel: '#3284EF', // "The Founder" label — independent from the above
  aboutTeamSectionBg: '#0a0a0a',
  teamRoleColor: '#3284EF',
  teamSocialHover: '#3284EF',

  // Project detail page
  projectDetailBg: '#000000',
  projectDetailAssetCardBg: '#111111',
  projectDetailOutcomeText: '#3284EF',
  projectDetailUpNextHover: '#3284EF',

  // Start a Project page (form)
  startFormSubmitGradientFrom: '#7519A2',
  startFormSubmitGradientVia: '#FC6737',
  startFormSubmitGradientTo: '#FCB338',
  formInputBg: '#111111',
  formInputFocusBorder: '#3284EF',
  formRadioAccent: '#3284EF',

  // Contact page
  contactSocialIconBg: '#111111',
  contactSocialIconHoverBg: '#3284EF',
  contactEmailHover: '#3284EF',
  contactSendButtonHoverBg: '#3284EF',
  contactFormCardBg: '#0a0a0a',
  contactSuccessIcon: '#3284EF',

  // Footer
  footerBg: '#000000',
  footerAdminLinkHover: '#3284EF',
};

// A generic, always-available fallback image — used whenever a CMS image
// field is empty or the URL it points to 404s, so a broken link never shows
// up as a broken-image icon on the live site.
// Plain dark tile (no stock photo): shown only if an uploaded image is missing.
const FALLBACK_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='5'%3E%3Crect width='4' height='5' fill='%23101010'/%3E%3C/svg%3E";

// --- UTILITY COMPONENTS & HELPERS ---

const getThumbnail = (project) => {
  // Still image for places that can't show video (e.g. thumbnail strips):
  // the card thumbnail if it is an image, else the banner, else the legacy field.
  const isStill = (u) => u && detectMediaType(u) === 'image';
  const card = project.cardMedia?.media || project.cardMedia?.video_url;
  const banner = project.bannerMedia?.media || project.bannerMedia?.video_url;
  if (isStill(card)) return card;
  if (isStill(banner)) return banner;
  if (isStill(project.thumbnail)) return project.thumbnail;
  const firstSlide = getSlides(project).find(sl => sl.type === 'image');
  if (firstSlide) return firstSlide.url;

  const fullWidthImg = project.content?.blocks?.find(b => b.type === 'full-width-image' || b.type === 'image');
  if (fullWidthImg) return fullWidthImg.url;

  const gallery = project.content?.blocks?.find(b => b.type === 'gallery');
  if (gallery && gallery.images && gallery.images.length > 0) return gallery.images[0];

  return FALLBACK_IMAGE;
};

// Drop-in replacement for <img> that swaps to a fallback if the CMS-supplied
// URL is missing or fails to load, instead of showing a broken image icon.
// --- RESPONSIVE IMAGES (Netlify Image CDN) ---
// Site images are uploaded at full poster size (up to 2160x2700). Shown as-is,
// every one costs 13-23MB of phone memory once decoded, and the All Work page
// shows ~19 at once (~270MB). Phone browsers give up at that point and the page
// paints black, and stays broken for the next pages too. Netlify's Image CDN
// resizes on the fly, so each spot downloads a copy close to the size it is
// actually shown at. Pass `sizes` to opt an image in. Locally (vite dev/preview)
// the CDN isn't there, and if it ever fails the original file is used instead.
const IMG_WIDTHS = [320, 480, 640, 960, 1280, 1920, 2560];
const canOptimize = (u) =>
  typeof u === 'string' && u.startsWith('/') && !u.startsWith('//') &&
  !/\.(gif|svg)(\?|$)/i.test(u) &&
  typeof window !== 'undefined' && !/^(localhost|127\.|0\.0\.0\.0)/.test(window.location.hostname);
const cdnImage = (u, w) => `/.netlify/images?url=${encodeURIComponent(u)}&w=${w}&q=90`;

const SafeImage = ({ src, fallback = FALLBACK_IMAGE, sizes, ...props }) => {
  // 0 = resized CDN copy, 1 = original file, 2 = fallback placeholder
  const [stage, setStage] = useState(0);
  useEffect(() => { setStage(0); }, [src]);
  const optimized = !!sizes && stage === 0 && canOptimize(src);
  const current = !src || stage === 2 ? fallback : src;
  return (
    <img
      decoding="async"
      {...props}
      src={optimized ? cdnImage(src, 960) : current}
      srcSet={optimized ? IMG_WIDTHS.map((w) => `${cdnImage(src, w)} ${w}w`).join(', ') : undefined}
      sizes={optimized ? sizes : undefined}
      onError={() => setStage((st) => (st >= 2 ? st : optimized ? 1 : 2))}
    />
  );
};

// Renders the CMS-uploaded logo (content/site.json -> navLogo / footerLogo)
// for whichever spot it's used in, falling back to the default letter mark
// if nothing has been uploaded for that spot. Nav and footer are fully
// independent: different image, and each has its own height class below
// so you can size them separately.
const Logo = ({ variant = "nav" }) => {
  // The CMS can hand back a list when several files are picked; use the first.
  const pick = (v) => (Array.isArray(v) ? v[0] : v);
  const src = pick(variant === "footer" ? SITE.footerLogo : SITE.navLogo);
  // Heights come from the CMS (Site Settings > General & Hero), independently
  // for the nav and the footer. Default is 16px.
  const height = (variant === "footer" ? SITE.footerLogoHeight : SITE.navLogoHeight) || 16;

  if (src && variant === "footer") {
    // Footer logo spans the full content width (sized by the container, not a fixed height)
    return <img src={src} alt="GB Studios" className="block w-full h-auto select-none" draggable={false} />;
  }

  if (src) {
    return (
      <div className="flex items-center group cursor-pointer z-50 relative">
        <img
          src={src}
          alt="GB Studios"
          style={{ height: `${height}px` }}
          className="w-auto object-contain transition-opacity duration-500 group-hover:opacity-80"
        />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 group cursor-pointer z-50 relative" style={{ '--logo-hover': COLORS.logoLetterHover }}>
      <div className="w-8 h-8 rounded-sm bg-white flex items-center justify-center text-black font-bold text-xl group-hover:bg-[var(--logo-hover)] transition-colors duration-500">G</div>
      <div className="w-8 h-8 rounded-sm border border-white flex items-center justify-center text-white font-bold text-xl group-hover:border-[var(--logo-hover)] transition-colors duration-500">B</div>
      <span className="font-semibold text-lg ml-1 tracking-wider hidden sm:block group-hover:text-[var(--logo-hover)] transition-colors duration-500">STUDIOS</span>
    </div>
  );
};

// Hover used on every action button: the fill slides up and out to reveal white,
// the label slides up with it and turns black.
const SWIPE_EASE = 'ease-[cubic-bezier(0.76,0,0.24,1)]';
const SwipeFill = ({ fill }) => (
  <span aria-hidden className={`absolute inset-0 transition-transform duration-500 ${SWIPE_EASE} group-hover:-translate-y-full`} style={{ background: fill }} />
);
const SwipeLabel = ({ children }) => (
  <span className="relative block overflow-hidden whitespace-nowrap">
    <span className={`block text-white transition-transform duration-500 ${SWIPE_EASE} group-hover:-translate-y-full`}>{children}</span>
    <span aria-hidden className={`absolute inset-0 block translate-y-full text-black transition-transform duration-500 ${SWIPE_EASE} group-hover:translate-y-0`}>{children}</span>
  </span>
);
const SwipeArrow = ({ className = 'w-[18px] h-[18px]' }) => (
  <ArrowRight className={`relative shrink-0 text-white group-hover:text-black transition-colors duration-500 ${className}`} strokeWidth={1.75} />
);

const MagneticButton = ({ children, onClick, className = '', variant = 'primary', magnetic = true, arrow = false, centerOnPhone = false }) => {
  const buttonRef = useRef(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e) => {
    if (!magnetic) return;
    const { clientX, clientY } = e;
    const { left, top, width, height } = buttonRef.current.getBoundingClientRect();
    // Small, clamped pull so the button never drifts out of its frame
    const clamp = (v) => Math.max(-6, Math.min(6, v));
    setPosition({ x: clamp((clientX - (left + width / 2)) * 0.12), y: clamp((clientY - (top + height / 2)) * 0.12) });
  };
  const handleMouseLeave = () => setPosition({ x: 0, y: 0 });

  const baseStyles = "relative inline-flex items-center rounded-[4px] font-medium tracking-wide overflow-hidden group transition-all duration-300";
  const isPrimary = variant === 'primary';
  const variants = {
    primary: `bg-white px-8 py-4 ${centerOnPhone ? 'justify-center gap-3 sm:justify-between sm:gap-10' : 'justify-between gap-10'}`,
    // dark outlined button: simply turns white on hover
    secondary: 'justify-center px-8 py-4 border border-white/20 text-white bg-black/50 backdrop-blur-sm hover:bg-white hover:text-black hover:border-white',
    gradient: `justify-center px-8 py-4 ${THEME.gradient} text-white`
  };

  return (
    <motion.button
      ref={buttonRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      animate={{ x: position.x, y: position.y }}
      transition={{ type: "spring", stiffness: 150, damping: 15, mass: 0.1 }}
      className={`${baseStyles} ${variants[variant]} ${className}`}
    >
      {isPrimary ? (
        <>
          <SwipeFill fill={COLORS.primaryButtonBg} />
          <SwipeLabel>{children}</SwipeLabel>
          {arrow && <SwipeArrow />}
        </>
      ) : (
        <span className="relative z-10 flex items-center gap-2">{children}</span>
      )}
    </motion.button>
  );
};

// Start Project button: review-section gradient (no grain). On hover the colour
// swipes up and out to reveal white, and the label slides up with it.
const CTA_GRADIENT = 'linear-gradient(110deg, #ff5a1a 0%, #e0457a 34%, #8a3fc4 68%, #3a6bff 100%)';
const GradientCTA = ({ onClick, className = '', children = 'Start Project', arrow = true }) => (
  <button onClick={onClick} className={`group relative overflow-hidden rounded-[4px] bg-white text-sm font-medium inline-flex items-center justify-between gap-8 ${className}`}>
    <SwipeFill fill={CTA_GRADIENT} />
    <SwipeLabel>{children}</SwipeLabel>
    {arrow && <SwipeArrow className="w-4 h-4" />}
  </button>
);

// Scroll parallax: returns a y offset (px) that moves from `from` to `to` while the
// element scrolls through the screen. No movement for reduced-motion users.
const useParallaxY = (ref, from, to, offset = ['start end', 'end start']) => {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset });
  return useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [from, to]);
};

// --- MOTION HELPERS ---
// Mouse effects only run with a real mouse, and never for visitors who asked for less motion.
const useMouseEffects = () => {
  const reduce = useReducedMotion();
  const [mouse] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  return mouse && !reduce;
};
const EASE_OUT = [0.16, 1, 0.3, 1];

// Heading whose words rise into place when it scrolls into view.
const RiseText = ({ as = 'h2', text, className = '', delay = 0 }) => {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  if (reduce) return <Tag className={className}>{text}</Tag>;
  return (
    <Tag className={className} initial="off" whileInView="on" viewport={{ once: true, margin: '0px 0px -60px 0px' }} transition={{ staggerChildren: 0.07, delayChildren: delay }}>
      {String(text).split(' ').map((word, i, all) => (
        <React.Fragment key={i}>
          <span className="word-mask"><motion.span className="inline-block" variants={{ off: { y: '115%' }, on: { y: '0%', transition: { duration: 0.9, ease: EASE_OUT } } }}>{word}</motion.span></span>
          {i < all.length - 1 ? ' ' : ''}
        </React.Fragment>
      ))}
    </Tag>
  );
};

// Text that lights up word by word as you scroll through it.
const LitWord = ({ progress, from, to, children }) => {
  const opacity = useTransform(progress, [from, to], [0.2, 1]);
  return <motion.span style={{ opacity }}>{children}</motion.span>;
};
const LitText = ({ as: Tag = 'p', text, className = '' }) => {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.9', 'end 0.55'] });
  const words = String(text).split(/\s+/).filter(Boolean);
  return (
    <Tag ref={ref} className={className}>
      {reduce ? text : words.map((w, i) => (
        <LitWord key={i} progress={scrollYProgress} from={i / words.length} to={Math.min(1, (i + 2) / words.length)}>{w}{i < words.length - 1 ? ' ' : ''}</LitWord>
      ))}
    </Tag>
  );
};

// Round label that follows the mouse over anything marked data-cursor="Label".
const CursorLabel = () => {
  const on = useMouseEffects();
  const [label, setLabel] = useState('');
  const x = useMotionValue(-200);
  const y = useMotionValue(-200);
  const sx = useSpring(x, { stiffness: 420, damping: 34, mass: 0.5 });
  const sy = useSpring(y, { stiffness: 420, damping: 34, mass: 0.5 });
  useEffect(() => {
    if (!on) return undefined;
    let seen = '';
    const check = (target) => {
      const next = target?.closest?.('[data-cursor]')?.dataset.cursor || '';
      // Appear where the mouse is, instead of flying in from the last spot
      if (next && !seen) { sx.jump(x.get()); sy.jump(y.get()); }
      seen = next;
      setLabel(next);
    };
    const move = (e) => { x.set(e.clientX); y.set(e.clientY); check(e.target); };
    const scroll = () => { if (x.get() >= 0) check(document.elementFromPoint(x.get(), y.get())); };
    const leave = () => check(null);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('scroll', scroll, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('scroll', scroll);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [on]);
  const last = useRef('');
  if (label) last.current = label;
  if (!on) return null;
  return (
    <motion.div aria-hidden className="fixed left-0 top-0 z-[60] pointer-events-none" style={{ x: sx, y: sy }}>
      <motion.span
        className="absolute -left-[31px] -top-[31px] w-[62px] h-[62px] rounded-full border border-white/30 bg-black/30 backdrop-blur-[7px] backdrop-saturate-150 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_8px_32px_rgba(0,0,0,0.25)] text-white text-[13px] font-semibold [text-shadow:0_1px_6px_rgba(0,0,0,0.55)] flex items-center justify-center"
        initial={false} animate={{ scale: label ? 1 : 0 }} transition={{ duration: 0.35, ease: EASE_OUT }}
      >{last.current}</motion.span>
    </motion.div>
  );
};

// Menu link: on hover the word rolls up and an identical one follows it.
const RollLabel = ({ children }) => (
  <span className="relative block overflow-hidden">
    <span className={`block transition-transform duration-500 ${SWIPE_EASE} group-hover:-translate-y-full`}>{children}</span>
    <span aria-hidden className={`absolute inset-0 translate-y-full transition-transform duration-500 ${SWIPE_EASE} group-hover:translate-y-0`}>{children}</span>
  </span>
);

// Big call-to-action button: label left, arrow right. Fixed max width on desktop, full width on phones.
const BigCTA = ({ children, onClick, className = '' }) => (
  <MagneticButton onClick={onClick} magnetic={false} arrow className={`w-full md:max-w-[580px] ${className}`}>{children}</MagneticButton>
);

// Gradient for the last section before the footer (About and Contact): black on top,
// blue rising in the bottom-left and purple in the bottom-right, so the black footer stands apart.
const ENDING_GRADIENT = [
  'radial-gradient(75% 55% at 0% 100%, #3478e8 0%, rgba(52,120,232,0) 100%)',
  'radial-gradient(75% 55% at 100% 100%, #5a1a8a 0%, rgba(90,26,138,0) 100%)',
  'linear-gradient(to bottom, #000000 0%, #000000 30%, #120f2c 72%, #231f66 100%)',
].join(', ');

// Eased colour stops so the blue and purple melt into the black instead of sitting in a low strip.
const easeRadial = (at, [r, g, b]) =>
  `radial-gradient(95% 80% at ${at}, rgba(${r},${g},${b},1) 0%, rgba(${r},${g},${b},0.78) 14%, rgba(${r},${g},${b},0.5) 32%, rgba(${r},${g},${b},0.26) 50%, rgba(${r},${g},${b},0.1) 68%, rgba(${r},${g},${b},0.02) 86%, rgba(${r},${g},${b},0) 100%)`;
const ENDING_GRADIENT_SOFT = [
  easeRadial('0% 100%', [52, 120, 232]),
  easeRadial('100% 100%', [90, 26, 138]),
  'linear-gradient(to bottom, #000000 0%, #000000 10%, #05040c 30%, #0b0a22 58%, #15133f 82%, #1d1b58 100%)',
].join(', ');


// Gradient band that closes pages whose last section is plain black, so the black footer stands apart.
const EndingBand = () => <div aria-hidden className="h-[429px] md:h-[640px]" style={{ background: ENDING_GRADIENT_SOFT }} />;

// --- GLOBAL MEDIA HANDLER ---
// How far the video has loaded without a gap from where it is now. (Browsers fetch the
// end of the file early, so the last loaded piece says nothing about the middle.)
const loadedUpTo = (v) => {
  for (let i = 0; i < v.buffered.length; i++) {
    if (v.buffered.start(i) <= v.currentTime + 0.1 && v.buffered.end(i) >= v.currentTime) return v.buffered.end(i);
  }
  return v.currentTime;
};
const UniversalMedia = ({ media, className, muted = true, loop = true, controls = false, autoPlayInView = true, waitForBuffer = false }) => {
  const ref = useRef(null);
  const isInView = useInView(ref, { margin: "0px 0px 200px 0px" });
  const videoRef = useRef(null);
  const [videoFailed, setVideoFailed] = useState(false);
  // waitForBuffer: on a slow connection, hold the picture until the rest can load
  // faster than it plays, instead of starting early and stuttering.
  const [ready, setReady] = useState(!waitForBuffer);

  useEffect(() => {
    if (!waitForBuffer || ready) return;
    const began = performance.now();
    let from = null;
    const id = setInterval(() => {
      const v = videoRef.current;
      if (!v) return;
      const waited = (performance.now() - began) / 1000;
      const loaded = loadedUpTo(v);
      if (from === null) from = loaded < v.duration ? loaded : 0;
      const left = v.duration - loaded; // NaN until the length is known. Busy scenes load slower, hence the 0.5 below
      const speed = (loaded - from) / waited; // seconds of video loaded per second
      const canFinish = left < 0.3 || (speed > 0 && left / speed < (v.duration - v.currentTime) * 0.5);
      // Some phones load nothing more until play() is called
      const idle = waited > 1 && v.networkState !== v.NETWORK_LOADING;
      if (canFinish || idle || waited > 30) setReady(true);
    }, 200);
    return () => clearInterval(id);
  }, [waitForBuffer, ready]);

  // Ran out of video half way (the connection got slower): load a proper stretch again
  const onStall = () => {
    const v = videoRef.current;
    if (v && v.currentTime > 0.5 && loadedUpTo(v) < v.duration - 0.5) setReady(false);
  };

  useEffect(() => {
    if (autoPlayInView && videoRef.current) {
      if (isInView && ready) videoRef.current.play().catch(() => {});
      else videoRef.current.pause();
    }
  }, [isInView, autoPlayInView, ready]);

  if (!media || !media.url) return null;

  let type = media.type;
  if (!type) {
    if (media.url.includes('youtube.com') || media.url.includes('youtu.be')) type = 'youtube';
    else if (media.url.includes('vimeo.com')) type = 'vimeo';
    else if (media.url.match(/\.(mp4|webm|mov|gif)$/i)) type = 'video';
    else type = 'image';
  }

  if (type === 'youtube') {
    const videoId = media.url.split('v=')[1]?.split('&')[0] || media.url.split('youtu.be/')[1];
    return (
      <iframe
        className={className}
        src={`https://www.youtube.com/embed/${videoId}?autoplay=${autoPlayInView ? 1 : 0}&mute=${muted ? 1 : 0}&loop=${loop ? 1 : 0}&controls=${controls ? 1 : 0}&playlist=${videoId}`}
        allow="autoplay; encrypted-media"
        allowFullScreen
      />
    );
  }

  if (type === 'vimeo') {
    const vimeoUrl = media.url.includes('player.vimeo.com') ? media.url : `https://player.vimeo.com/video/${media.url.split('/').pop()}`;
    const separator = vimeoUrl.includes('?') ? '&' : '?';
    return (
      <iframe
        className={className}
        src={`${vimeoUrl}${separator}autoplay=${autoPlayInView ? 1 : 0}&muted=${muted ? 1 : 0}&loop=${loop ? 1 : 0}&background=${!controls ? 1 : 0}`}
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
      />
    );
  }

  if (type === 'video') {
    // If a video file 404s or fails to decode, fall back to a static image
    // instead of leaving a black box on the page.
    if (videoFailed) {
      return media.poster
        ? <img src={media.poster} alt="" className={className} />
        : <div className={className} style={{ backgroundColor: '#101010' }} />;
    }
    return (
      <div ref={ref} className="w-full h-full relative">
        <video
          ref={videoRef}
          src={media.url}
          className={className}
          muted={muted}
          loop={loop}
          controls={controls}
          playsInline
          poster={media.poster || undefined}
          preload={media.poster || waitForBuffer ? 'auto' : 'metadata'}
          onWaiting={waitForBuffer ? onStall : undefined}
          onError={() => setVideoFailed(true)}
        />
      </div>
    );
  }

  return <SafeImage src={media.url} alt={media.title || "Media"} className={className} loading="lazy" sizes="(max-width: 767px) 100vw, 86vw" />;
};

// Card thumbnail / page banner: image, GIF or video, chosen per project in the CMS.
const pickProjectMedia = (project, slot) =>
  resolveProjectMedia(project, slot) || { url: getThumbnail(project), type: 'image' };

// Default `sizes` fits the project grid (2 columns on phone, up to 3 on desktop).
const ProjectMedia = ({ media, alt, className, sizes = '(max-width: 767px) 50vw, 34vw' }) => {
  if (media.type === 'image') return <SafeImage src={media.url} alt={alt} className={className} loading="lazy" sizes={sizes} />;
  return <UniversalMedia media={media} className={`${className} pointer-events-none`} muted loop controls={false} />;
};

const LightboxVideoPlayer = ({ video, onClose }) => {
  if (!video) return null;
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 backdrop-blur-md p-4"
    >
      <button onClick={onClose} className="absolute top-8 right-8 text-white/50 hover:text-white transition-colors z-50">
        <X size={32} />
      </button>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
        transition={{ duration: 0.4, ease: [0.4, 0, 0.2, 1] }}
        className={`relative w-full max-w-6xl max-h-[90vh] flex items-center justify-center overflow-hidden rounded-[8px]`}
        style={{ aspectRatio: video.ratio === '9:16' ? 9 / 16 : video.ratio === '1:1' ? 1 / 1 : 16 / 9, backgroundColor: COLORS.lightboxBg }}
      >
        <UniversalMedia media={video} className="w-full h-full object-contain" controls={true} autoPlayInView={true} muted={false} />
        {video.title && (
          <div className="absolute bottom-4 left-4 text-white z-20">
            <p className="font-medium text-lg drop-shadow-md bg-black/50 px-3 py-1 rounded backdrop-blur">{video.title}</p>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
};

// --- HOME PAGE SECTIONS ---

const Hero = ({ onNavigate }) => {
  const { scrollY } = useScroll();
  const reduce = useReducedMotion();
  const y = useTransform(scrollY, [0, 1000], reduce ? [0, 0] : [0, 300]);
  // The headline and buttons lift a little faster than the page (no fade)
  const textY = useTransform(scrollY, [0, 700], reduce ? [0, 0] : [0, -140]);
  // No still frame: only the video shows, and it appears as soon as the connection allows.
  const heroMedia = { ...resolveHeroMedia(SITE.hero), poster: undefined };

  const getAlignmentClasses = (alignment) => {
    switch (alignment) {
      case 'bottom-left': return 'justify-end items-start text-left pb-24';
      case 'bottom-center': return 'justify-end items-center text-center pb-24';
      case 'bottom-right': return 'justify-end items-end text-right pb-24';
      case 'center-left': return 'justify-center items-start text-left';
      case 'center': return 'justify-center items-center text-center';
      case 'center-right': return 'justify-center items-end text-right';
      default: return 'justify-end items-start text-left pb-24';
    }
  };

  return (
    <section className="relative h-screen flex flex-col overflow-hidden">
      <motion.div style={{ y, backgroundColor: COLORS.pageBackground }} className="absolute inset-0 z-0">
        <UniversalMedia media={heroMedia} className="hero-media w-full h-full object-cover" autoPlayInView={true} waitForBuffer />
      </motion.div>

      {/* Hero darkening overlay — controls text readability over the media.
          Change HERO_DARKEN_BOTTOM below (0 to 1) to adjust strength.
          It's a gradient: HERO_DARKEN_BOTTOM opacity black at the bottom of
          the hero, fading to fully transparent at the top. */}
      <div
        className="absolute inset-0 z-10 pointer-events-none"
        style={{ background: `linear-gradient(to top, rgba(0,0,0,${HERO_DARKEN_BOTTOM}), rgba(0,0,0,0)), rgba(5,5,5,0.1)` }}
      />
      {/* Separate, second layer: fades to the site's dark background color
          right at the very bottom edge of the hero, so it blends into the
          section below it. Independent from the darkening overlay above. */}
      <div className="absolute inset-0 z-10 bg-gradient-to-t from-[#050505] via-transparent to-transparent pointer-events-none" />

      <div className={`relative z-20 px-6 w-full h-full max-w-page-pad mx-auto flex flex-col ${getAlignmentClasses(SITE.hero.alignment)}`}>
        <motion.div className="max-w-4xl lg:max-w-none" style={{ y: textY }}>
          <h1 className="text-5xl md:text-7xl lg:text-[4.5rem] lg:whitespace-nowrap font-bold tracking-tighter mb-4 leading-[1] text-white drop-shadow-xl">
            {SITE.hero.headline.split(' ').map((word, i) => (
              <React.Fragment key={i}>{i > 0 && ' '}<span className="word-mask"><span className="word-rise" style={{ '--d': `${200 + i * 110}ms` }}>{word}</span></span></React.Fragment>
            ))}
          </h1>
          <p className="text-xl md:text-2xl text-white/90 mb-10 font-light max-w-2xl drop-shadow-md seq" style={{ '--d': '520ms' }}>
            {SITE.hero.subheadline}
          </p>

          <div className={`flex flex-col sm:flex-row gap-4 ${SITE.hero.alignment.includes('right') ? 'justify-end' : SITE.hero.alignment.includes('center') ? 'justify-center' : 'justify-start'} seq`} style={{ '--d': '720ms' }}>
            <MagneticButton arrow centerOnPhone magnetic={false} className="w-full sm:w-auto sm:min-w-[230px]" onClick={() => document.getElementById('work').scrollIntoView({ behavior: 'smooth' })}>
              View Projects
            </MagneticButton>
            <MagneticButton variant="secondary" magnetic={false} className="w-full sm:w-auto" onClick={() => onNavigate('start')}>
              Start A Project
            </MagneticButton>
          </div>
        </motion.div>
      </div>

      {/* Scroll cue (tablet/desktop): mouse outline with a dot that slides down */}
      <motion.button
        type="button"
        aria-label="Scroll down"
        onClick={() => document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' })}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.8 }}
        className="absolute z-20 bottom-5 md:bottom-8 left-1/2 -translate-x-1/2 hidden sm:flex w-[26px] h-[42px] rounded-full border-2 border-white/60 hover:border-white justify-center pt-2 transition-colors"
      >
        <motion.span
          className="block w-[4px] h-[8px] rounded-full bg-white"
          animate={{ y: [0, 12, 12], opacity: [1, 0, 0] }}
          transition={{ duration: 1.8, times: [0, 0.7, 1], repeat: Infinity, ease: 'easeInOut' }}
        />
      </motion.button>

      {/* Scroll cue (phone): touch screens have no mouse, so a gently bouncing
          double chevron, the usual "swipe up for more" hint on mobile */}
      <motion.button
        type="button"
        aria-label="Scroll down"
        onClick={() => document.getElementById('work')?.scrollIntoView({ behavior: 'smooth' })}
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 0.8 }}
        className="absolute z-20 bottom-4 left-1/2 -translate-x-1/2 sm:hidden p-2 text-white/75"
      >
        <motion.span className="block" animate={{ y: [0, 7, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}>
          <ChevronsDown size={30} strokeWidth={1.75} />
        </motion.span>
      </motion.button>
    </section>
  );
};

// Deep fade on all four edges. Two separate masks (sides, then top/bottom) on nested
// elements, which is more reliable than combining two masks on one element.
const FADE_SIDES = {
  WebkitMaskImage: 'linear-gradient(to right, transparent 0%, #000 20%, #000 80%, transparent 100%)',
  maskImage: 'linear-gradient(to right, transparent 0%, #000 20%, #000 80%, transparent 100%)',
};
// Fully transparent at the very edge (so no card edge shows), easing in deep.
const FADE_VERTICAL = {
  WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, transparent 6%, rgba(0,0,0,0.35) 20%, #000 42%, #000 58%, rgba(0,0,0,0.35) 80%, transparent 94%, transparent 100%)',
  maskImage: 'linear-gradient(to bottom, transparent 0%, transparent 6%, rgba(0,0,0,0.35) 20%, #000 42%, #000 58%, rgba(0,0,0,0.35) 80%, transparent 94%, transparent 100%)',
};

// Smooth (smoothstep) fade: many stops so there is no visible edge where the fade begins.
const easedMask = (dir, pct) => {
  const steps = 12, up = [], down = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, v = (t * t * (3 - 2 * t)).toFixed(3);
    up.push(`rgba(0,0,0,${v}) ${(t * pct).toFixed(1)}%`);
    down.unshift(`rgba(0,0,0,${v}) ${(100 - t * pct).toFixed(1)}%`);
  }
  const g = `linear-gradient(${dir}, ${up.join(', ')}, ${down.join(', ')})`;
  return { WebkitMaskImage: g, maskImage: g };
};
const TICKER_FADE_SIDES = easedMask('to right', 30);
const TICKER_FADE_VERT = easedMask('to bottom', 22);

// One strip of project thumbnails, scrolled with a CSS (compositor) animation so it
// stays smooth on phones. The list is repeated so half the track is a seamless loop.
// Same scroll speed (px/s) for every ticker on the site: the loop time is worked out from
// the track's real width, so bigger/smaller strips all travel at the same pace.
const TICKER_SPEED = { phone: 46, desktop: 72 };
const useMarqueeDuration = (ref, speed, dep) => {
  const [d, setD] = useState(null);
  useEffect(() => {
    const calc = () => { const el = ref.current; if (el && el.scrollWidth) setD(Math.round(el.scrollWidth / 2 / speed)); };
    calc();
    window.addEventListener('resize', calc);
    return () => window.removeEventListener('resize', calc);
  }, [speed, dep]);
  return d;
};

const MarqueeRow = ({ items, duration = 130, reverse = false }) => {
  const copies = [...items, ...items, ...items, ...items];
  const phone = useIsPhone();
  const trackRef = useRef(null);
  const speed = (phone ? TICKER_SPEED.phone : TICKER_SPEED.desktop) * (reverse ? 130 / 150 : 1);
  const d = useMarqueeDuration(trackRef, speed, items.length);
  return (
    <div className="flex">
      <div ref={trackRef} className={`marquee-track ${reverse ? 'marquee-reverse' : ''}`} style={{ '--marquee-duration': `${d || duration}s` }}>
        {copies.map((img, i) => (
          <div key={i} className="w-[190px] md:w-[320px] aspect-[1080/1350] mr-2 overflow-hidden flex-shrink-0">
            <SafeImage src={img} className="w-full h-full object-cover" alt="Project snapshot" sizes="(max-width: 767px) 190px, 320px" />
          </div>
        ))}
      </div>
    </div>
  );
};

const BrandTicker = () => {
  const brands = (SITE.brands || []).filter(Boolean);
  // 6 copies so each half is wide enough to fill the content area before looping
  const tickerItems = [...brands, ...brands, ...brands, ...brands, ...brands, ...brands];

  if (brands.length === 0 || SITE.showBrandTicker === false) return null;

  // Size and speed come from the CMS. Speed 1-10 (higher = faster) -> seconds per loop.
  const logoHeight = SITE.tickerLogoHeight || 40;
  const speed = Math.min(10, Math.max(1, SITE.tickerSpeed || 5));
  const duration = 150 / speed;

  return (
    <div className="py-8 border-y border-white/5" style={{ backgroundColor: COLORS.tickerBg }}>
      <div className="max-w-page-pad mx-auto px-6">
        <div className="overflow-hidden flex" style={FADE_MASK}>
          <motion.div
            animate={{ x: ["0%", "-50%"] }}
            transition={{ ease: "linear", duration, repeat: Infinity }}
            className="flex gap-16 md:gap-32 min-w-max items-center"
          >
            {tickerItems.map((logoUrl, i) => (
              <img
                key={i}
                src={logoUrl}
                alt="Brand logo"
                className="w-auto object-contain"
                style={{ height: `${logoHeight}px` }}
              />
            ))}
          </motion.div>
        </div>
      </div>
    </div>
  );
};


// Full-screen viewer for projects that don't have their own page: swipe, arrows,
// dots and keyboard. Shows the project's name, client, year and category.
// Works out the exact size that fills the space without cropping. The picture's own pixel
// size is ignored on purpose: smaller files used to open smaller than the screen on phones.
const useFit = (w, h) => {
  const [ratio, setRatio] = useState(0);
  if (!w || !h || !ratio) return [{ width: '100%', height: '100%', opacity: ratio ? 1 : 0 }, setRatio];
  const width = Math.min(w, h * ratio);
  return [{ width, height: width / ratio, maxWidth: 'none' }, setRatio];
};
// One slide inside the swipe track. It eases (fades and shrinks slightly) as it
// leaves the centre, so you see it travel away while the next one comes in.
const SlideItem = ({ slide, i, x, w, h, active, title }) => {
  const side = w < 768 ? 0 : 96; // phones: edge to edge
  const [fit, setRatio] = useFit(w - side * 2, h - (w < 768 ? 16 : 32));
  const dist = useTransform(x, (v) => Math.min(1, Math.abs(-v / (w || 1) - i)));
  const opacity = useTransform(dist, (d) => 1 - d * 0.55);
  const scale = useTransform(dist, (d) => 1 - d * 0.06);
  const videoRef = useRef(null);
  useEffect(() => {
    const v = videoRef.current; if (!v) return;
    if (active) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause();
  }, [active]);
  return (
    <motion.div className="shrink-0 h-full flex items-center justify-center" style={{ width: w || '100%', opacity, scale }}>
      {slide.type === 'image' ? (
        <SafeImage src={slide.url} sizes="100vw" alt={`${title} ${i + 1}`} draggable={false} onClick={(e) => e.stopPropagation()} style={fit} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} className="object-contain select-none md:rounded-[4px]" />
      ) : slide.type === 'video' ? (
        <video ref={videoRef} src={slide.url} onClick={(e) => e.stopPropagation()} style={fit} onLoadedMetadata={(e) => setRatio(e.currentTarget.videoWidth / e.currentTarget.videoHeight || 1)} className="md:rounded-[4px]" controls muted loop playsInline preload="metadata" />
      ) : (
        <div className="w-full max-w-5xl aspect-video" onClick={(e) => e.stopPropagation()}><UniversalMedia media={slide} className="w-full h-full rounded-[4px]" controls muted={false} autoPlayInView={false} /></div>
      )}
    </motion.div>
  );
};

const SlideViewer = ({ project, slides, onClose, nextProject, onNext, onStart }) => {
  const [index, setIndex] = useState(0);
  const [w, setW] = useState(0);
  const [h, setH] = useState(0);
  const stageRef = useRef(null);
  const x = useMotionValue(0);
  const many = slides.length > 1;
  const last = slides.length - 1;
  const ease = [0.22, 1, 0.36, 1];

  // Track the stage size so every slide is exactly one screen wide and as big as it can be.
  useEffect(() => {
    const el = stageRef.current;
    const measure = () => { setW(el.clientWidth); setH(el.clientHeight); };
    measure();
    // Also catches phone browser bars sliding in and out
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { if (w) x.set(-index * w); }, [w]);
  // "Next project" swaps the project inside the open viewer: start again at its first slide
  useLayoutEffect(() => { setIndex(0); x.stop(); x.set(0); }, [project.slug]);

  const goTo = (n) => {
    const t = Math.max(0, Math.min(last, n));
    setIndex(t);
    animate(x, -t * w, { type: 'tween', duration: 0.42, ease });
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goTo(index + 1);
      if (e.key === 'ArrowLeft') goTo(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    try { window.__lenis?.stop(); } catch (e) {}
    return () => { document.body.style.overflow = prev; try { window.__lenis?.start(); } catch (e) {} };
  }, []);

  const onDragEnd = (e, info) => {
    const passed = Math.abs(info.offset.x) > w * 0.12 || Math.abs(info.velocity.x) > 300;
    const dir = passed ? (info.offset.x < 0 ? 1 : -1) : 0;
    goTo(index + dir);
  };

  const meta = [project.client, project.year].filter(Boolean).join(' \u2014 ');

  return createPortal(
    <motion.div
      className="fixed inset-0 z-[200] flex flex-col bg-black/[0.97] text-white"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={onClose}
      role="dialog" aria-label={project.title}
    >
      <div className="flex items-start justify-between gap-4 px-5 md:px-10 pt-4 md:pt-7 pb-2 md:pb-0" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0">
          <h3 className="text-xl md:text-2xl font-semibold tracking-tight truncate">{project.title}</h3>
          <p className="text-white/50 text-sm mt-1">{[meta, project.category].filter(Boolean).join('  \u00b7  ')}</p>
        </div>
        <div className="flex items-center gap-4 shrink-0">
          {many && <span className="text-white/60 text-sm tabular-nums">{index + 1} / {slides.length}</span>}
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-full border border-white/10 hover:bg-white/10 transition-colors"><X size={18} /></button>
        </div>
      </div>

      <div ref={stageRef} className="relative flex-1 min-h-0 overflow-hidden">
        <div key={project.slug} className="viewer-in h-full">
        <motion.div
          className="flex h-full"
          style={{ x, touchAction: 'pan-y pinch-zoom' }}
          drag={many ? 'x' : false}
          dragConstraints={{ left: -last * w, right: 0 }}
          dragElastic={0.12}
          dragMomentum={false}
          onDragEnd={onDragEnd}
        >
          {slides.map((sl, i) => (
            <SlideItem key={sl.url} slide={sl} i={i} x={x} w={w} h={h} active={i === index} title={project.title} />
          ))}
        </motion.div>
        </div>

        {many && index > 0 && (
          <button onClick={(e) => { e.stopPropagation(); goTo(index - 1); }} aria-label="Previous" className="hidden md:flex absolute left-6 top-1/2 -translate-y-1/2 w-11 h-11 items-center justify-center rounded-full border border-white/10 bg-black/40 hover:bg-white/10 transition-colors"><ChevronLeft size={20} /></button>
        )}
        {many && index < last && (
          <button onClick={(e) => { e.stopPropagation(); goTo(index + 1); }} aria-label="Next" className="hidden md:flex absolute right-6 top-1/2 -translate-y-1/2 w-11 h-11 items-center justify-center rounded-full border border-white/10 bg-black/40 hover:bg-white/10 transition-colors"><ChevronRight size={20} /></button>
        )}
      </div>

      {many && (
        <div className="flex justify-center gap-2 pt-1 pb-3 md:pt-0 md:pb-5" onClick={(e) => e.stopPropagation()}>
          {slides.map((_, i) => (
            <button key={i} aria-label={`Go to ${i + 1}`} onClick={() => goTo(i)}
              className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? 'w-6 bg-white' : 'w-1.5 bg-white/30 hover:bg-white/60'}`} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-4 px-5 md:px-10 py-3.5 md:py-5 border-t border-white/10 text-sm" onClick={(e) => e.stopPropagation()}>
        <button onClick={onStart} className="text-white/70 hover:text-white transition-colors text-left">Start a project like this</button>
        {nextProject && (
          <button onClick={onNext} className="group flex items-center gap-2 font-medium min-w-0">
            <span className="hidden md:inline text-white/50 font-normal">Next:</span>
            <span className="hidden md:inline truncate max-w-[280px]">{nextProject.title}</span>
            <span className="md:hidden">Next project</span>
            <ArrowRight size={16} className="shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
          </button>
        )}
      </div>
    </motion.div>,
    document.body
  );
};

// --- PAGE ADDRESSES (URLs) ---
// Every page has its own web address, so refresh keeps you on the same page,
// the phone/browser back button works, and any page or project can be shared:
//   /                          home
//   /work                      all projects   (/work/event-visuals for one category)
//   /projects/<project-file>   a project (case study page, or its slides viewer)
//   /about  /contact  /start-a-project
// Netlify already sends every address to index.html (netlify.toml), and the
// app reads the address to decide what to show.
const slugify = (str) => String(str || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const ROUTE_PATHS = { home: '/', work: '/work', about: '/about', contact: '/contact', start: '/start-a-project' };
// Project category -> the matching option in the Start a Project form, so a visitor
// coming from an event poster lands on a form with "Event Visuals" already picked.
const SERVICE_OF = { 'Brand Identity': 'brand', 'Event Visuals': 'event', 'Music Covers': 'music', 'Campaign Visuals': 'campaign', Motion: 'motion' };
const PATH_ROUTES = Object.fromEntries(Object.entries(ROUTE_PATHS).map(([r, p]) => [p, r]));
const pathFor = (route, project = null, category = 'All') => {
  if (route === 'project' && project) return `/projects/${project.slug}`;
  if (route === 'work' && category && category !== 'All') return `/work/${slugify(category)}`;
  if (route === 'start' && SERVICE_OF[category]) return `/start-a-project?service=${SERVICE_OF[category]}`;
  return ROUTE_PATHS[route] || '/';
};
// The Motion filter only appears once there are clips under "Motion Reel Categories" in the CMS.
const HAS_MOTION = Object.values(MOTION_PROJECTS).some((videos) => videos.length > 0);
const FILTERS = [...(HAS_MOTION ? ['Motion'] : []), ...CATEGORIES.map((c) => c.name)];
const categoryFromSlug = (slug) =>
  FILTERS.find((c) => slugify(c) === slug) || 'All';
// Reads the current address -> { route, project, category }. Unknown addresses show home.
// Pass an address to read that one instead.
const parseLocation = (address) => {
  if (typeof window === 'undefined') return { route: 'home', project: null, category: 'All' };
  const url = new URL(address || window.location.href, window.location.origin);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const m = path.match(/^\/projects\/([^/]+)$/);
  if (m) {
    const project = PROJECTS.find((p) => p.slug === decodeURIComponent(m[1]));
    if (project) return { route: 'project', project, category: 'All' };
  }
  // One category: /work/brand-identity (older links used /work?category=brand-identity)
  const cat = path.match(/^\/work\/([^/]+)$/)?.[1] || (path === '/work' && url.searchParams.get('category'));
  if (cat) return { route: 'work', project: null, category: categoryFromSlug(cat) };
  const route = PATH_ROUTES[path];
  return { route: route || 'home', project: null, category: 'All', unknown: !route };
};
const workTitle = (category) => `${category === 'All' ? 'Selected Work' : category} — GB Studios`;
const PAGE_TITLES = { home: 'GB Studios — Brand Identity, Event Visuals & Cover Art', work: 'Selected Work — GB Studios', about: 'About — GB Studios', contact: 'Contact — GB Studios', start: 'Start a Project — GB Studios' };

// --- SCROLL MEMORY ---
// Going Back should land you exactly where you were on that page (e.g. back on
// the home page at the project card you tapped). Browsers don't do this reliably
// for this site (smooth scrolling + content built by JavaScript), so the site
// remembers each page's scroll spot itself and puts you back there.
const newKey = () => Math.random().toString(36).slice(2, 10);
// Each history entry carries: k = its scroll key, i = how many pages of this site are
// behind it, plus extras (chosen filter, page behind an open project).
const stampEntry = (path, extra) => {
  const st = window.history.state || {};
  window.history.replaceState({ ...st, gb: true, k: st.k || newKey(), i: st.i ?? arrivedFrom(), ...extra }, '', path);
};
const arrivedFrom = () => {
  try {
    const next = +sessionStorage.getItem('nav:next') || 0;
    sessionStorage.removeItem('nav:next');
    if (window.history.length < 2) return 0; // a new tab has nothing to go back to
    if (next) return next;
    return document.referrer && new URL(document.referrer).origin === window.location.origin ? 1 : 0;
  } catch (e) { return 0; }
};
const canGoBack = () => (window.history.state?.i || 0) > 0;
const saveScroll = () => {
  try { const k = window.history.state?.k; if (k) sessionStorage.setItem('scroll:' + k, String(Math.round(window.scrollY))); } catch (e) {}
};
const restoreScroll = (always = false) => {
  let y = 0;
  try {
    const nav = performance.getEntriesByType?.('navigation')?.[0];
    if (!always && nav?.type !== 'back_forward') return;
    y = +sessionStorage.getItem('scroll:' + window.history.state?.k) || 0;
  } catch (e) { return; }
  if (!y) return;
  // Re-apply a few times while images and fonts settle, unless the visitor starts scrolling
  let touched = false;
  const stop = () => { touched = true; };
  window.addEventListener('wheel', stop, { once: true, passive: true });
  window.addEventListener('touchstart', stop, { once: true, passive: true });
  const go = () => {
    if (touched) return;
    try { if (window.__lenis) window.__lenis.scrollTo(y, { immediate: true, force: true }); } catch (e) {}
    window.scrollTo(0, y);
  };
  requestAnimationFrame(go);
  [120, 350, 700, 1200].forEach((t) => setTimeout(go, t));
};
if (typeof window !== 'undefined') {
  try { window.history.scrollRestoration = 'manual'; } catch (e) {}
  let t = null;
  window.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(saveScroll, 120); }, { passive: true });
  window.addEventListener('pagehide', saveScroll);
}

// --- PAGE LOADS ---
// Every page is a real page load (like a normal website): tapping a link asks the
// browser for that address, the browser's own loading indicator runs, and the
// old page is fully cleared before the new one starts. This replaced in-place page
// swapping, which on phones could hang and leave a blank page until a refresh.
// A thin bar at the top also shows instantly, so a tap always gets feedback.
const startPageLoad = () => {
  try {
    if (document.getElementById('page-progress')) return;
    const bar = document.createElement('div');
    bar.id = 'page-progress';
    document.body.appendChild(bar);
  } catch (e) {}
};
const goTo = (path) => {
  saveScroll();
  startPageLoad();
  try { sessionStorage.setItem('nav:next', String((window.history.state?.i || 0) + 1)); } catch (e) {}
  window.location.assign(path);
};
// Coming back via the browser's back/forward cache: clear a leftover loading bar.
if (typeof window !== 'undefined') {
  window.addEventListener('pageshow', () => { document.getElementById('page-progress')?.remove(); });
}
// "Back" buttons: always return to the exact page (and scroll spot) the visitor was on.
// Only when this is the first page they opened (a shared link, Google, Instagram) is there
// nothing to go back to; then `fallback` opens instead of leaving the site.
const goBack = (fallback = '/') => {
  if (!canGoBack()) { goTo(fallback); return; }
  saveScroll();
  startPageLoad();
  window.history.back();
};

// Lets any project card open a slides project from anywhere (home, work, related grids).
const SlidesContext = createContext(null);

// A real link (<a href>) for in-site pages: long-press / right-click to copy or
// open in a new tab works, while a normal tap switches page without a reload.
const PageLink = ({ href, onNavigate, children, ...rest }) => (
  <a
    href={href}
    onClick={(e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      onNavigate();
    }}
    {...rest}
  >{children}</a>
);

const ProjectCard = ({ project, onClick, showCategory = true, details = true }) => {
  const cardMedia = pickProjectMedia(project, 'cardMedia');
  const slides = getSlides(project);
  const asSlides = opensAsSlides(project);
  const openSlides = useContext(SlidesContext);
  const reduce = useReducedMotion();
  return (
    <motion.a
      href={pathFor('project', project)}
      data-cursor={asSlides ? 'Open' : 'View'}
      initial={reduce ? false : { opacity: 0, y: 56 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      transition={{ duration: 0.9, ease: EASE_OUT }}
      className="group cursor-pointer flex flex-col gap-2.5 md:gap-3"
      onClick={(e) => {
        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        if (asSlides && openSlides) openSlides(project); else onClick(project);
      }}
    >
      <div className="relative overflow-hidden rounded-none border border-white/5" style={{ aspectRatio: cardRatioOf(project), backgroundColor: COLORS.projectCardBg }}>
        <ProjectMedia media={cardMedia} alt={project.title} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-60 group-hover:opacity-40 transition-opacity duration-500" />
        {showCategory && <div className="absolute top-1.5 left-1.5 md:top-3 md:left-3 px-1.5 py-[5px] bg-black/70 rounded-[2px] text-[9px] leading-none font-medium border border-white/10 uppercase tracking-normal text-white">{project.category}</div>}
        {asSlides && slides.length > 1 && (
          <div className="absolute top-1.5 right-1.5 md:top-3 md:right-3 px-1.5 py-[5px] bg-black/70 rounded-[2px] text-[9px] leading-none font-medium border border-white/10 text-white flex items-center gap-1" title="Swipe through"><Layers size={9} />{slides.length}</div>
        )}
        {!details && (
          <div className="hidden md:block absolute inset-x-0 bottom-0 px-4 pb-4 pt-20 z-10 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none bg-gradient-to-t from-black/70 via-black/30 to-transparent">
            <h3 className="text-lg font-semibold tracking-tight leading-tight translate-y-5 group-hover:translate-y-0 transition-transform duration-500 ease-out [text-shadow:0_1px_8px_rgba(0,0,0,0.6)]">{project.title}</h3>
          </div>
        )}
      </div>
      {details && (
      <div>
        <h3 className="text-base md:text-2xl font-semibold tracking-tight leading-tight">{project.title}</h3>
        <p className="text-white/50 text-xs md:text-sm mt-0.5">{[project.client, project.year].filter(Boolean).join(' \u2014 ')}</p>
      </div>
      )}
    </motion.a>
  );
};


// Balanced masonry: cards keep their own shape (square covers, 4:5 posters) and
// each next card goes under the currently shortest column, so reading order
// stays left-to-right and nothing is cropped.
const useColumnCount = () => {
  const calc = () => (typeof window === 'undefined' ? 3 : window.innerWidth >= 1024 ? 3 : window.innerWidth >= 768 ? 2 : 2);
  const [n, setN] = useState(calc);
  useEffect(() => {
    const on = () => setN(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return n;
};

const useIsPhone = () => {
  const calc = () => typeof window !== 'undefined' && window.innerWidth < 768;
  const [v, setV] = useState(calc);
  useEffect(() => {
    const on = () => setV(calc());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return v;
};

const MasonryGrid = ({ projects, onSelect, showCategory = true, details = true }) => {
  const count = useColumnCount();
  const phone = useIsPhone();
  const titleH = details ? 0.2 : 0;
  const gapY = details ? 'gap-y-5 md:gap-y-6' : 'gap-y-2';
  const card = (p) => <ProjectCard key={p.id} project={p} onClick={onSelect} showCategory={showCategory} details={details} />;
  const masonry = (list, n) => {
    const cols = Array.from({ length: n }, () => ({ h: 0, items: [] }));
    list.forEach((p) => {
      const target = cols.reduce((m, c) => (c.h < m.h ? c : m), cols[0]);
      target.items.push(p);
      target.h += 1 / cardRatioOf(p) + titleH;
    });
    return (
      <div className="flex items-start gap-x-2">
        {cols.map((c, i) => (
          <div key={i} className={`flex-1 min-w-0 flex flex-col ${gapY}`}>{c.items.map(card)}</div>
        ))}
      </div>
    );
  };

  return masonry(projects, count);
};

const WorkSection = ({ onProjectSelect, limit, onViewAll, standalone = false, initialCategory = 'All' }) => {
  const categories = ['All', ...FILTERS];
  const Heading = standalone ? 'h1' : 'h2';
  // On the home page the picked filter is kept with the page, so coming Back shows it again
  const [activeCategory, setActiveCategory] = useState(() => {
    const kept = !standalone && window.history.state?.filter;
    return kept && categories.includes(kept) ? kept : initialCategory;
  });
  useEffect(() => { if (standalone) setActiveCategory(initialCategory); }, [standalone, initialCategory]);
  const pickCategory = (cat) => { setActiveCategory(cat); if (!standalone) stampEntry(undefined, { filter: cat }); };
  const [playingVideo, setPlayingVideo] = useState(null);

  // Home "All" = only the projects marked "Show on home page" (max `limit`).
  // Any other filter lists every project in that category, even on the home page.
  const phone = useIsPhone();
  const cap = limit ? (phone ? (Number(SITE.homeProjectLimitPhone) || 8) : (Number(SITE.homeProjectLimit) || 9)) : 0;
  const homeCurated = !!limit && activeCategory === 'All';
  const pool = homeCurated ? PROJECTS.filter(p => p.showOnHome) : PROJECTS;
  const matching = activeCategory === 'All' ? pool : pool.filter(p => p.category === activeCategory);
  // On the home page a category can have its own cap ("Home page limit" in Decap); blank/0 = show all.
  const catLimit = limit && activeCategory !== 'All' ? Number(CATEGORIES.find(c => c.name === activeCategory)?.homeLimit) || 0 : 0;
  const filteredProjects = homeCurated ? matching.slice(0, cap) : catLimit > 0 ? matching.slice(0, catLimit) : matching;
  // On the All Work page, picking a filter updates the address (no new history entry)
  useEffect(() => {
    if (!standalone) return;
    const path = pathFor('work', null, activeCategory);
    // Only while the address is a /work one (a slides project open on top keeps its own address)
    if (!window.location.pathname.startsWith('/work')) return;
    if (window.location.pathname + window.location.search !== path) stampEntry(path);
    document.title = workTitle(activeCategory);
  }, [standalone, activeCategory]);

  const renderMotionSubcategories = () => (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-24 w-full">
      {Object.entries(MOTION_PROJECTS).map(([subcat, videos]) => (
        <div key={subcat} className="space-y-8">
          <h3 className="text-3xl font-bold tracking-tight border-b border-white/10 pb-4">{subcat}</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {videos.map((vid) => {
              const resolved = resolveVideo(vid);
              return (
                <div
                  key={vid.id}
                  className="relative group cursor-pointer overflow-hidden rounded-lg border border-white/5 hover:border-[var(--motion-hover-border)]/50 transition-all"
                  style={{ aspectRatio: vid.ratio === '9:16' ? 9 / 16 : vid.ratio === '1:1' ? 1 / 1 : 16 / 9, backgroundColor: COLORS.motionVideoCardBg, '--motion-hover-border': COLORS.motionVideoCardHoverBorder }}
                  onClick={() => setPlayingVideo(resolved)}
                >
                  <UniversalMedia media={resolved} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" autoPlayInView={false} />
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="w-12 h-12 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/20">
                      <Play fill="white" size={16} />
                    </div>
                  </div>
                  <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black to-transparent opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="text-sm font-medium truncate drop-shadow-md text-white">{vid.title}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </motion.div>
  );

  return (
    <section id="work" className={`px-6 max-w-page-pad mx-auto min-h-screen ${standalone ? 'pt-36 pb-24' : 'py-24'}`}>
      <div className="flex flex-col mb-16 gap-8">
        <Heading
          className={`text-4xl md:text-6xl font-bold tracking-tight pb-2 max-w-max bg-clip-text text-transparent ${standalone ? 'seq' : ''}`}
          style={{ backgroundImage: `linear-gradient(to right, ${COLORS.workHeadingGradientFrom}, ${COLORS.workHeadingGradientVia}, ${COLORS.workHeadingGradientTo})` }}
        >
          {!standalone ? 'Selected Work' : activeCategory === 'All' ? 'All Selected Work' : activeCategory}
        </Heading>
        <div className={`flex flex-wrap gap-2 ${standalone ? 'seq' : ''}`} style={{ '--d': '140ms' }}>
          {categories.map(cat => (
            <PageLink
              key={cat}
              href={pathFor('work', null, cat)}
              onNavigate={() => pickCategory(cat)}
              aria-current={activeCategory === cat ? 'true' : undefined}
              className={`px-5 py-2 rounded-[4px] text-sm font-medium border transition-all duration-300 ${activeCategory === cat ? 'border-transparent' : 'border-white/25 hover:border-white/40'} ${activeCategory === cat ? 'text-black' : 'text-white/70 hover:text-white hover:bg-[var(--filter-hover-bg)]'}`}
              style={{ backgroundColor: activeCategory === cat ? COLORS.workFilterActiveBg : COLORS.workFilterInactiveBg, '--filter-hover-bg': COLORS.workFilterInactiveHoverBg }}
            >
              {cat}
            </PageLink>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeCategory === 'Motion' ? renderMotionSubcategories() : (
          <motion.div key={`grid-${activeCategory}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <MasonryGrid projects={filteredProjects} onSelect={onProjectSelect} showCategory={activeCategory === 'All'} details={phone ? false : (limit ? !!SITE.homeCardDetails : true)} />
          </motion.div>
        )}
      </AnimatePresence>

      {onViewAll && (
        <div className="mt-20 flex justify-center">
          <BigCTA onClick={() => onViewAll(activeCategory)}>View all projects</BigCTA>
        </div>
      )}

      <AnimatePresence>
        {playingVideo && <LightboxVideoPlayer video={playingVideo} onClose={() => setPlayingVideo(null)} />}
      </AnimatePresence>
    </section>
  );
};

// Tells the card where the mouse is, so its light can follow (see .spot in index.css)
const spotlight = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
};
const ProcessSection = () => {
  // The two poster strips also slide with the scroll, in opposite directions
  const stripsRef = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: stripsRef, offset: ['start end', 'end start'] });
  const slideA = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [0, -320]);
  const slideB = useTransform(scrollYProgress, [0, 1], reduce ? [0, 0] : [-320, 0]);
  const steps = [
    { title: 'Discover', desc: 'Deep dive into brand ethos, objectives, and market landscape to find the unique angle.' },
    { title: 'Strategy', desc: 'Architecting a roadmap that aligns creative vision with tangible business outcomes.' },
    { title: 'Design', desc: 'Iterative crafting of visual assets using cutting-edge tools and artistic intuition.' },
    { title: 'Deliver', desc: 'Flawless execution and handover of scalable, production-ready assets.' }
  ];

  const allThumbnails = PROJECTS.map(p => getThumbnail(p)).filter(Boolean);
  // Two rows going opposite ways; the second row uses a different order.
  const rowA = allThumbnails;
  const rowB = [...allThumbnails].reverse();

  return (
    <section className="py-24 overflow-hidden" style={{ backgroundColor: COLORS.processSectionBg }}>
      <div className="max-w-page-pad mx-auto px-6 mb-24">
        <RiseText text="Our Process" className="text-4xl md:text-5xl font-bold mb-16 tracking-tight" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          {steps.map((step, i) => (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 48 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
              transition={{ duration: 0.9, delay: i * 0.1, ease: EASE_OUT }}
              onPointerMove={spotlight}
              className="spot relative overflow-hidden p-8 rounded-[8px] border border-white/5 hover:border-[var(--process-hover-border)]/30 transition-colors group"
              style={{ backgroundColor: COLORS.processCardBg, '--process-hover-border': COLORS.processCardHoverBorder }}
            >
              <div className="text-5xl font-light text-white/10 mb-6 group-hover:text-[var(--process-hover-border)]/50 transition-colors">0{i + 1}</div>
              <h3 className="text-2xl font-semibold mb-4">{step.title}</h3>
              <p className="text-white/60 leading-relaxed text-sm">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="max-w-page-pad mx-auto px-6">
        <div ref={stripsRef} className="overflow-hidden" style={FADE_SIDES}>
          <div className="flex flex-col gap-2 py-8" style={FADE_VERTICAL}>
            <motion.div style={{ x: slideA }}><MarqueeRow items={rowA} duration={130} /></motion.div>
            <motion.div style={{ x: slideB }}><MarqueeRow items={rowB} duration={150} reverse /></motion.div>
          </div>
        </div>
      </div>
    </section>
  );
};

const PushingBoundariesSection = () => {
  return (
    <section className="py-32 px-6 relative overflow-hidden border-y border-white/5" style={{ backgroundColor: COLORS.boundariesSectionBg }}>
      <div className="max-w-page mx-auto text-center flex flex-col items-center">
        <RiseText text="Pushing visual boundaries." className="text-4xl md:text-6xl font-bold mb-8 tracking-tight max-w-3xl" />
        <LitText className="text-lg md:text-2xl leading-relaxed max-w-3xl font-light" text="GB Studios was founded on a simple principle: aesthetic excellence combined with strategic rigor. We are a collective of directors, designers, and technologists who believe that every brand deserves to move beautifully." />
      </div>
    </section>
  );
};

// Stand-in painted under the reviews image so the section never flashes a flat
// colour while the (large) image downloads. Roughly matches the gradient's colours.
const REVIEWS_PLACEHOLDER = 'radial-gradient(60% 70% at 12% 12%, #fb5519 0%, transparent 70%), radial-gradient(45% 55% at 92% 8%, #f3e9f6 0%, transparent 70%), radial-gradient(55% 60% at 8% 95%, #4290ff 0%, transparent 70%), radial-gradient(70% 70% at 90% 90%, #2b076c 0%, transparent 75%)';
// --- SOCIAL LINKS (Site Settings > Social Links) ---
// A network only shows on the site once its handle/URL is filled in the CMS.
const SOCIAL_LINKS = [
  { key: 'instagram', label: 'Instagram', Icon: Instagram },
  { key: 'twitter', label: 'Twitter (X)', Icon: Twitter },
  { key: 'linkedin', label: 'LinkedIn', Icon: Linkedin },
];
const SOCIAL_BASE = { instagram: 'https://instagram.com/', twitter: 'https://x.com/', linkedin: 'https://linkedin.com/in/' };
const socialUrl = (key) => {
  const v = (SITE.socials?.[key] || '').trim();
  if (!v) return '';
  if (/^https?:\/\//i.test(v)) return v;
  return SOCIAL_BASE[key] + v.replace(/^@/, '');
};
// The icon set has no WhatsApp logo
const WhatsAppIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.53.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.2-.24-.59-.49-.51-.67-.52l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.87 1.21 3.07c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.42.25-.69.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35zM12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88a9.83 9.83 0 0 1 9.88 9.89c0 5.45-4.44 9.88-9.88 9.88zm8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89a11.82 11.82 0 0 0-3.48-8.42z" />
  </svg>
);

// WhatsApp: a local Nigerian number (0816...) becomes +234 816... for wa.me
const whatsappUrl = () => {
  let d = String(SITE.socials?.whatsapp || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = '234' + d.slice(1);
  return `https://wa.me/${d}?text=${encodeURIComponent("Hi GB Studios, I'd like to talk about a project.")}`;
};
const SocialLink = ({ href, children, ...rest }) => href
  ? <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>{children}</a>
  : <span aria-disabled="true" {...rest} className={`${rest.className || ''} cursor-default pointer-events-none`}>{children}</span>;

const ReviewAvatar = ({ t }) => t.image
  ? <SafeImage src={t.image} alt={t.author} sizes="56px" className="w-14 h-14 shrink-0 rounded-full object-cover border-2 border-white/30" />
  : <div className="w-14 h-14 shrink-0 rounded-full border-2 border-white/30 bg-white/15 flex items-center justify-center"><UserRound size={26} className="text-white/80" strokeWidth={1.75} /></div>;

const REVIEW_GLASS = 'bg-black/20 backdrop-blur-[40px] backdrop-saturate-150 rounded-[8px] border border-white/20 text-white shadow-[0_8px_32px_rgba(0,0,0,0.15)]';

const ReviewContent = ({ t }) => (
  <>
    <div>
      <Quote className="w-8 h-8 md:w-10 md:h-10 text-white/30 mb-4 md:mb-6" />
      <p className="text-lg md:text-2xl font-medium leading-relaxed mb-6 md:mb-8 text-white">"{t.text}"</p>
    </div>
    <div className="flex items-center gap-4">
      <ReviewAvatar t={t} />
      <div>
        <div className="font-bold text-lg text-white">{t.author}</div>
        <div className="text-white/70 text-sm">{t.role}</div>
        <div className="flex gap-1 mt-1">{[...Array(t.stars || 5)].map((_, s) => <Star key={s} size={14} color={COLORS.reviewStar} fill={COLORS.reviewStar} />)}</div>
      </div>
    </div>
  </>
);

const ReviewCard = ({ t, className = '' }) => (
  <div className={`${REVIEW_GLASS} p-8 md:p-10 flex flex-col justify-between flex-shrink-0 ${className}`}>
    <ReviewContent t={t} />
  </div>
);

// Phone: one review at a time. It holds, then swipes to the next, and loops.
// Visitors can also swipe it themselves; the dots show where they are.
const REVIEW_HOLD_MS = 5000;
const ReviewSlider = () => {
  const [i, setI] = useState(0);
  const n = TESTIMONIALS.length;
  useEffect(() => {
    if (n < 2) return;
    const id = setTimeout(() => setI((v) => (v + 1) % n), REVIEW_HOLD_MS);
    return () => clearTimeout(id);
  }, [i, n]);
  const go = (d) => setI((v) => (v + d + n) % n);
  return (
    <div>
      {/* The glass card stays put so its blur is always rendered (phones only
          redraw a backdrop blur once a moving element settles). Only the review
          inside slides. Every review shares one grid cell, so the card is as
          tall as the longest review and never jumps. */}
      <div className={`${REVIEW_GLASS} grid overflow-hidden`}>
        {TESTIMONIALS.map((t, k) => (
          <motion.div
            key={k}
            className="[grid-area:1/1] p-6 flex flex-col justify-between"
            initial={false}
            animate={{ x: k === i ? '0%' : k === (i - 1 + n) % n ? '-110%' : '110%', opacity: k === i ? 1 : 0 }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            drag={k === i ? 'x' : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.4}
            onDragEnd={(_, info) => { if (info.offset.x < -50) go(1); else if (info.offset.x > 50) go(-1); }}
            aria-hidden={k !== i}
          >
            <ReviewContent t={t} />
          </motion.div>
        ))}
      </div>
      {n > 1 && (
        <div className="flex justify-center gap-2 mt-6">
          {TESTIMONIALS.map((_, k) => (
            <button key={k} aria-label={`Review ${k + 1}`} onClick={() => setI(k)}
              className={`h-1.5 rounded-full transition-all duration-300 ${k === i ? 'w-6 bg-white' : 'w-1.5 bg-white/40'}`} />
          ))}
        </div>
      )}
    </div>
  );
};

const TestimonialsMarquee = () => {
  const phone = useIsPhone();
  if (!TESTIMONIALS.length) return null;

  // Repeat the list until one half of the track is wider than the content area,
  // then double it so the -50% loop is seamless.
  const reps = Math.max(1, Math.ceil(2400 / (TESTIMONIALS.length * 532)));
  const half = Array.from({ length: reps }, () => TESTIMONIALS).flat();
  const items = [...half, ...half];

  // Background: colour (default) or an image set in Site Settings > Reviews Section Background
  const useImage = SITE.reviews?.bg_type === 'image' && SITE.reviews?.bg_image;

  return (
    <section
      className="min-h-screen md:min-h-0 flex flex-col justify-center md:block py-12 md:py-32 text-white overflow-hidden relative"
      style={useImage
        ? { backgroundColor: '#8d3a82', backgroundImage: `url("${SITE.reviews.bg_image}"), ${REVIEWS_PLACEHOLDER}`, backgroundSize: 'cover', backgroundPosition: 'center' }
        : { backgroundColor: COLORS.testimonialsSectionBg }}
    >
      {useImage
        ? <div className="absolute inset-0 bg-black/10" />
        : <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10 mix-blend-overlay"></div>}
      <div className="w-full max-w-page-pad mx-auto px-6 relative z-30 mb-8 md:mb-16 flex justify-between items-end">
        <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-white">What Our<br className="md:hidden" /> Clients Say</h2>
      </div>
      {useImage && (() => {
        const cw = 'min(100%, calc(var(--page) + 3rem))', L = `calc((100% - ${cw}) / 2)`, R = `calc((100% + ${cw}) / 2)`, F = `calc(${cw} * 0.12)`;
        const m = `linear-gradient(to right, #000 0, #000 ${L}, transparent calc(${L} + ${F}), transparent calc(${R} - ${F}), #000 ${R}, #000 100%)`;
        return <div aria-hidden className="absolute inset-0 z-20 pointer-events-none" style={{
          backgroundImage: `linear-gradient(rgba(0,0,0,.1), rgba(0,0,0,.1)), url("${SITE.reviews.bg_image}"), ${REVIEWS_PLACEHOLDER}`,
          backgroundSize: 'cover', backgroundPosition: 'center', WebkitMaskImage: m, maskImage: m }} />;
      })()}
      <div className="w-full max-w-page-pad mx-auto px-6 relative z-10">
        {phone ? <ReviewSlider /> : (
        <div className="overflow-hidden flex" style={useImage ? undefined : FADE_MASK}>
          <motion.div animate={{ x: ["0%", "-50%"] }} transition={{ ease: "linear", duration: 40, repeat: Infinity }} className="flex gap-8 min-w-max">
            {items.map((t, i) => <ReviewCard key={i} t={t} className="w-[400px] md:w-[500px]" />)}
          </motion.div>
        </div>
        )}
      </div>
    </section>
  );
};

// Closing invitation above the footer, on the same gradient that used to be an empty band.
const ClosingCTA = ({ title, onStart }) => {
  const mouse = useMouseEffects();
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);
  const glowX = useSpring(gx, { stiffness: 60, damping: 20 });
  const glowY = useSpring(gy, { stiffness: 60, damping: 20 });
  const [lit, setLit] = useState(false);
  const move = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    gx.set(e.clientX - r.left); gy.set(e.clientY - r.top);
    if (!lit) { glowX.jump(e.clientX - r.left); glowY.jump(e.clientY - r.top); setLit(true); }
  };
  return (
  <section onPointerMove={mouse ? move : undefined} onPointerLeave={() => setLit(false)} className="relative overflow-hidden px-6 min-h-[429px] md:min-h-[640px] flex items-center justify-center text-center" style={{ background: ENDING_GRADIENT_SOFT }}>
    {/* Warm light from the brand gradient that follows the mouse */}
    {mouse && <motion.div aria-hidden className={`absolute left-0 top-0 pointer-events-none transition-opacity duration-700 ${lit ? 'opacity-100' : 'opacity-0'}`} style={{ x: glowX, y: glowY }}>
      <div className="w-[760px] h-[760px] -ml-[380px] -mt-[380px]" style={{ background: 'radial-gradient(closest-side, rgba(255,90,26,0.42), rgba(224,69,122,0.2) 45%, rgba(224,69,122,0) 100%)' }} />
    </motion.div>}
    <div className="relative w-full max-w-5xl py-20">
      <RiseText text={title} className="text-4xl md:text-6xl font-bold tracking-tight mb-4 md:mb-6" />
      <p className="text-white/70 text-lg md:text-xl font-light mb-8 md:mb-10 max-w-xl mx-auto">Tell us what you have in mind and when you need it. We'll take it from there.</p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <MagneticButton arrow centerOnPhone magnetic={false} className="w-full sm:w-auto sm:min-w-[230px]" onClick={onStart}>Start a project</MagneticButton>
        {whatsappUrl() && <MagneticButton variant="secondary" magnetic={false} className="w-full sm:w-auto" onClick={() => window.open(whatsappUrl(), '_blank', 'noopener')}>Chat on WhatsApp</MagneticButton>}
      </div>
    </div>
  </section>
  );
};

// --- DYNAMIC PROJECT PAGE BUILDER ---


// --- CASE STUDY BLOCKS ---
// Scroll-reveal wrapper: gentle fade-up, once. Skipped for reduced-motion users.
const Reveal = ({ children, delay = 0, className = '' }) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '0px 0px -80px 0px' }}
      transition={{ duration: 0.8, delay, ease: [0.4, 0, 0.2, 1] }}
    >
      {children}
    </motion.div>
  );
};

// Image that settles from a slight zoom as it scrolls through the viewport.
const DriftImage = ({ src, alt = '', drift = true, className = '', ratio }) => {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const scale = useTransform(scrollYProgress, [0, 0.5, 1], [1.07, 1.02, 1.07]);
  const y = useTransform(scrollYProgress, [0, 1], ['-2%', '2%']);
  const animate = drift && !reduce;
  return (
    <div ref={ref} className={`overflow-hidden ${className}`} style={ratio ? { aspectRatio: ratio } : undefined}>
      <motion.div style={animate ? { scale, y } : undefined} className={ratio ? 'w-full h-full' : ''}>
        <SafeImage src={src} alt={alt} loading="lazy" sizes="(max-width: 767px) 100vw, 86vw" className={ratio ? 'w-full h-full object-cover block' : 'w-full h-auto block'} />
      </motion.div>
    </div>
  );
};

const hexToRgb = (hex) => {
  const h = (hex || '').replace('#', '');
  if (h.length !== 6) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const isLight = (hex) => {
  const c = hexToRgb(hex);
  return c ? (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) > 160 : false;
};

const Swatch = ({ colour, index }) => {
  const [copied, setCopied] = useState(false);
  const reduce = useReducedMotion();
  const rgb = hexToRgb(colour.hex);
  const light = isLight(colour.hex);
  const copy = () => {
    try { navigator.clipboard.writeText(colour.hex); } catch (e) {}
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };
  return (
    <motion.button
      type="button"
      onClick={copy}
      initial={reduce ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      whileHover={{ y: -4, transition: { duration: 0.35, ease: [0.4, 0, 0.2, 1] } }}
      viewport={{ once: true, margin: '0px 0px -60px 0px' }}
      transition={{ duration: 0.9, delay: index * 0.12, ease: [0.4, 0, 0.2, 1] }}
      className="group relative text-left rounded-[4px] p-5 md:p-6 aspect-[4/5] md:aspect-[3/4] flex flex-col justify-between border border-white/10 overflow-hidden"
      style={{ backgroundColor: colour.hex, color: light ? '#141414' : '#ffffff' }}
      aria-label={`Copy ${colour.name} ${colour.hex}`}
    >
      <span className="text-[11px] uppercase tracking-[0.2em] opacity-70">{colour.role}</span>
      <span>
        <span className="block text-xl md:text-2xl font-bold tracking-tight mb-2">{colour.name}</span>
        <span className="block text-sm font-mono opacity-80">{copied ? 'Copied' : colour.hex.toUpperCase()}</span>
        {rgb && <span className="block text-xs font-mono opacity-60 mt-0.5">RGB {rgb.join(' · ')}</span>}
      </span>
    </motion.button>
  );
};

// Side-by-side images that always share the same height: each image's width is
// proportional to its own aspect ratio, so mixed shapes line up with no stagger.
const ImageRow = ({ images }) => {
  const [ratios, setRatios] = useState({});
  return (
    <div className="flex flex-col md:flex-row gap-2">
      {images.map((src, i) => (
        <div
          key={i}
          className="rounded-[4px] overflow-hidden border border-white/10 md:min-w-0"
          style={{ flex: `${ratios[i] || 1} 1 0%` }}
        >
          <SafeImage
            src={src}
            alt=""
            loading="lazy"
            sizes="(max-width: 767px) 100vw, 700px"
            className="w-full h-auto block"
            onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              if (w && h) setRatios((r) => (r[i] ? r : { ...r, [i]: w / h }));
            }}
          />
        </div>
      ))}
    </div>
  );
};

const BlockRenderer = ({ block }) => {
  switch (block.type) {
    case 'text':
      return <p className="text-base md:text-2xl font-light leading-[1.65] text-white/80 max-w-4xl">{block.text}</p>;
    case 'full-width-image':
    case 'image':
      return (
        <div className="w-full rounded-[4px] overflow-hidden border border-white/5" style={{ aspectRatio: block.ratio === '1:1' ? 1 / 1 : 21 / 9, backgroundColor: COLORS.projectDetailAssetCardBg }}>
          <UniversalMedia media={{ url: block.url, type: 'image' }} className="w-full h-full object-cover" />
        </div>
      );
    case 'two-column-image':
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="aspect-[4/5] rounded-[4px] overflow-hidden border border-white/5"><SafeImage src={block.img1} sizes="(max-width: 767px) 100vw, 50vw" className="w-full h-full object-cover" loading="lazy" /></div>
          <div className="aspect-[4/5] rounded-[4px] overflow-hidden border border-white/5"><SafeImage src={block.img2} sizes="(max-width: 767px) 100vw, 50vw" className="w-full h-full object-cover" loading="lazy" /></div>
        </div>
      );
    case 'gallery':
      return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {block.images.map((img, i) => (
            <div key={i} className="aspect-square rounded-[8px] overflow-hidden border border-white/5"><SafeImage src={img} sizes="(max-width: 767px) 100vw, 34vw" className="w-full h-full object-cover" loading="lazy" /></div>
          ))}
        </div>
      );
    case 'video':
      return (
        <div className="w-full rounded-[4px] overflow-hidden border border-white/5" style={{ aspectRatio: block.ratio === '1:1' ? 1 / 1 : 16 / 9, backgroundColor: COLORS.projectDetailAssetCardBg }}>
          <UniversalMedia media={resolveVideo(block)} className="w-full h-full object-cover" controls={false} muted={true} autoPlayInView={true} loop={true} />
        </div>
      );
    case 'section-heading':
      return (
        <div className="border-t border-white/10 pt-10">
          <div>
            <h2 className="text-2xl sm:text-3xl md:text-5xl font-bold tracking-tight">{block.title}</h2>
            {block.subtitle && <p className="mt-3 text-white/50 text-lg max-w-2xl">{block.subtitle}</p>}
          </div>
        </div>
      );
    case 'split': {
      const imgRight = block.side !== 'left';
      const bg = block.image_bg === 'light' ? '#f4f4f2' : block.image_bg === 'dark' ? '#141414' : 'transparent';
      return (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-14 items-center">
          <div className={`md:col-span-5 ${imgRight ? '' : 'md:order-2'}`}>
            {block.title && <h3 className="text-xl md:text-3xl font-bold tracking-tight mb-4 md:mb-5">{block.title}</h3>}
            <p className="text-base md:text-xl font-light leading-[1.65] text-white/70 whitespace-pre-line">{block.text}</p>
          </div>
          <div className={`md:col-span-7 ${imgRight ? '' : 'md:order-1'}`}>
            <div className="rounded-[4px] overflow-hidden border border-white/10" style={{ backgroundColor: bg }}>
              <DriftImage src={block.image} drift={block.image_bg === 'none' || !block.image_bg} />
            </div>
          </div>
        </div>
      );
    }
    case 'colour-palette':
      return (
        <div>
          {block.text && <p className="text-base md:text-xl font-light leading-[1.65] text-white/70 max-w-3xl mb-10">{block.text}</p>}
          <div className="grid grid-cols-2 md:[grid-template-columns:repeat(var(--n),minmax(0,1fr))] gap-2" style={{ '--n': Math.min((block.colours || []).length || 1, 6) }}>
            {(block.colours || []).map((c, i) => <Swatch key={i} colour={c} index={i} />)}
          </div>
        </div>
      );
    case 'values':
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-white/10 rounded-[4px] overflow-hidden border border-white/10">
          {(block.groups || []).map((g, gi) => (
            <div key={gi} className="bg-black p-8 md:p-12">
              <div className="text-white/40 uppercase tracking-widest text-sm mb-6">{g.title}</div>
              <ul className="space-y-3">
                {(g.items || []).map((it, ii) => (
                  <motion.li
                    key={ii}
                    initial={{ opacity: 0, x: -16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.6, delay: ii * 0.08 + gi * 0.1 }}
                    className="text-3xl md:text-5xl font-bold tracking-tight"
                  >{it}</motion.li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      );
    case 'showcase':
      return (
        <figure>
          <div className="rounded-[4px] overflow-hidden border border-white/10" style={block.bg ? { backgroundColor: block.bg } : undefined}>
            <DriftImage src={block.url} drift={block.drift !== false} />
          </div>
        </figure>
      );
    case 'showcase-pair':
      return <ImageRow images={[block.img1, block.img2, block.img3].filter(Boolean)} />;
    default:
      return null;
  }
};

// Every picture used inside a project page, in order, without repeats.
const collectProjectImages = (project) => {
  const out = [];
  const add = (v) => { const u = typeof v === 'string' ? v : v?.url || v?.image; if (u && !out.includes(u)) out.push(u); };
  (project.content?.blocks || []).forEach((b) => {
    if (!b) return;
    if (['image', 'full-width-image', 'showcase'].includes(b.type)) add(b.url);
    else if (b.type === 'two-column-image' || b.type === 'showcase-pair') [b.img1, b.img2, b.img3].forEach(add);
    else if (b.type === 'gallery') (b.images || []).forEach(add);
    else if (b.type === 'split') add(b.image);
  });
  return out;
};

// Slow, endless strip of the project's own images. Portrait slides are preferred; each
// item gets its exact shape up-front (measured once) so the track has a fixed width even
// before the pictures finish loading, which keeps it moving on phones.
const useImageShapes = (urls) => {
  const [shapes, setShapes] = useState({});
  const key = urls.join('|');
  useEffect(() => {
    let alive = true;
    urls.forEach((u) => {
      const im = new Image();
      im.onload = () => { if (alive && im.naturalWidth) setShapes((s) => (s[u] ? s : { ...s, [u]: im.naturalWidth / im.naturalHeight })); };
      // Only the shape is needed, so measure a small copy instead of the full-size file
      im.src = canOptimize(u) ? cdnImage(u, 320) : u;
    });
    return () => { alive = false; };
  }, [key]);
  return shapes;
};

const ProjectTicker = ({ project }) => {
  const all = collectProjectImages(project);
  const shapes = useImageShapes(all);
  if (all.length < 2 || all.some((u) => !shapes[u])) return null;
  const portrait = all.filter((u) => shapes[u] < 1);
  const imgs = portrait.length >= 4 ? portrait : all;
  let base = imgs;
  while (base.length < 8) base = [...base, ...imgs];
  const track = [...base, ...base];
  return <ProjectTickerTrack track={track} shapes={shapes} />;
};

const ProjectTickerTrack = ({ track, shapes }) => {
  const phone = useIsPhone();
  const trackRef = useRef(null);
  const d = useMarqueeDuration(trackRef, phone ? TICKER_SPEED.phone : TICKER_SPEED.desktop, track.length);
  return (
    <div className="mt-16 md:mt-24 overflow-hidden" style={TICKER_FADE_SIDES}>
     <div className="py-6" style={TICKER_FADE_VERT}>
      <div ref={trackRef} className="marquee-track" style={{ '--marquee-duration': `${d || 120}s` }}>
        {track.map((src, i) => (
          <div key={i} className="h-[237px] md:h-[400px] mr-2 flex-shrink-0 overflow-hidden" style={{ aspectRatio: shapes[src] }}>
            <SafeImage src={src} alt="" sizes="(max-width: 767px) 320px, 640px" className="w-full h-full object-cover block" />
          </div>
        ))}
      </div>
     </div>
    </div>
  );
};

const ProjectDetailPage = ({ project, onBack, onAllProjects, onSelectProject }) => {
  const [playingVideo, setPlayingVideo] = useState(null);


  const bannerRef = useRef(null);
  const bannerY = useParallaxY(bannerRef, 0, 90, ['start start', 'end start']);
  if (!project) return null;
  const related = PROJECTS.filter((p) => p.id !== project.id && p.category === project.category).slice(0, 6);

  const bannerMedia = pickProjectMedia(project, 'bannerMedia');
  const brandMotion = project.content.brandMotion?.active ? resolveVideo(project.content.brandMotion) : null;

  return (
    <motion.div initial={{ opacity: 0, y: 50 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 50 }} className="pb-32 min-h-screen" style={{ backgroundColor: COLORS.projectDetailBg }}>
      {/* Round back button: fixed under the nav, lined up with the nav's left edge, always visible */}
      {createPortal(
        <div className="fixed top-[76px] md:top-[104px] inset-x-0 z-[45] flex justify-center px-4 md:px-6 pointer-events-none">
          <div className="w-full max-w-page">
            <button onClick={onBack} aria-label="Back" className="pointer-events-auto w-11 h-11 flex items-center justify-center rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-white/90 hover:text-white hover:bg-black/70 transition-colors">
              <ChevronLeft size={22} />
            </button>
          </div>
        </div>,
        document.body
      )}
      {/* Full-bleed banner that runs right up under the floating nav */}
      <div ref={bannerRef} className={`relative w-full overflow-hidden ${project.heroRatio === '16:9' ? 'md:aspect-video' : 'md:aspect-[21/9]'} aspect-[4/3] min-h-[320px]`}>
        <motion.div className="absolute inset-0" style={{ y: bannerY, scale: 1.18 }}>
          <ProjectMedia media={bannerMedia} alt={project.title} sizes="100vw" className="w-full h-full object-cover" />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/25 to-transparent" />
        <div className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent pointer-events-none" />
        {/* Project title sits on the banner, over the shadow */}
        <div className="absolute inset-x-0 bottom-0 pb-6 md:pb-14">
          <div className="max-w-page-pad mx-auto px-6">
            <h1 className="text-4xl sm:text-5xl md:text-7xl lg:text-8xl font-bold tracking-tighter max-w-4xl leading-[1.02] [text-shadow:0_2px_24px_rgba(0,0,0,0.45)]"><span className="seq-mask"><span style={{ '--d': '150ms' }}>{project.title}</span></span></h1>
          </div>
        </div>
      </div>

      <div className="max-w-page-pad mx-auto px-6">
        <div className="mb-12 md:mb-24 mt-8 md:mt-12">
          <div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-6 text-sm seq" style={{ '--d': '420ms' }}>
              <div><div className="text-white/40 uppercase tracking-widest mb-1">Client</div><div className="font-medium">{project.client}</div></div>
              {project.year && <div><div className="text-white/40 uppercase tracking-widest mb-1">Year</div><div className="font-medium">{project.year}</div></div>}
              {project.industry && <div><div className="text-white/40 uppercase tracking-widest mb-1">Industry</div><div className="font-medium">{project.industry}</div></div>}
              {project.services?.length > 0 && <div><div className="text-white/40 uppercase tracking-widest mb-1">Services</div><div className="font-medium">{project.services.join(', ')}</div></div>}
            </div>
          </div>
        </div>

        <div className="space-y-12 md:space-y-24">
          {project.content.problem && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">The Problem</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed">{project.content.problem}</div>
            </div>
          )}
          {project.content.approach && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">Approach</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed">{project.content.approach}</div>
            </div>
          )}
          {project.content.strategy && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">Strategy</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed">{project.content.strategy}</div>
            </div>
          )}
          {project.content.solution && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">The Solution</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed">{project.content.solution}</div>
            </div>
          )}
          {project.content.identityDevelopment && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">Identity Dev.</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed">{project.content.identityDevelopment}</div>
            </div>
          )}

          {project.content.blocks && project.content.blocks.length > 0 && (
            <div>
              {project.content.blocks.map((block, idx, arr) => {
                const visual = (b) => ['showcase', 'showcase-pair', 'image', 'full-width-image', 'two-column-image', 'gallery', 'video'].includes(b?.type);
                // Stacked images sit tight together; text and headings keep generous space.
                const gap = idx === 0 ? '' : (visual(block) && visual(arr[idx - 1]) ? 'mt-2' : 'mt-16');
                const narrow = project.category === 'Music Covers' && block.type !== 'text' ? 'max-w-4xl mx-auto' : '';
                return (
                  <Reveal key={idx} className={`${gap} ${narrow}`}>
                    <BlockRenderer block={block} />
                  </Reveal>
                );
              })}
            </div>
          )}

          {project.content.outcome && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">Outcome</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed" style={{ color: COLORS.projectDetailOutcomeText }}>{project.content.outcome}</div>
            </div>
          )}
          {project.content.results && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-8 items-start border-t border-white/10 pt-8 md:pt-16">
              <div className="md:col-span-4 text-white/40 uppercase tracking-widest text-xs md:text-sm font-medium">Results</div>
              <div className="md:col-span-8 text-lg md:text-2xl font-light leading-[1.65] md:leading-relaxed" style={{ color: COLORS.projectDetailOutcomeText }}>{project.content.results}</div>
            </div>
          )}

          {brandMotion && (
            <div className="border-t border-white/10 pt-16">
              <h3 className="text-3xl font-bold mb-8 tracking-tight">Brand Motion Anthem</h3>
              <div className="w-full aspect-video border border-white/5 rounded-[4px] overflow-hidden cursor-pointer group relative" style={{ backgroundColor: COLORS.projectDetailAssetCardBg }} onClick={() => setPlayingVideo(brandMotion)}>
                <UniversalMedia media={brandMotion} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" autoPlayInView={false} />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="w-16 h-16 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/20">
                    <Play fill="white" size={24} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {project.content.motionAssets && project.content.motionAssets.length > 0 && (
            <div className="border-t border-white/10 pt-16">
              <h3 className="text-3xl font-bold mb-8 tracking-tight">Motion Assets</h3>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {project.content.motionAssets.map((asset, i) => {
                  const resolved = resolveVideo(asset);
                  return (
                    <div key={i} className="relative group cursor-pointer overflow-hidden rounded-lg border border-white/5" style={{ aspectRatio: asset.ratio === '9:16' ? 9 / 16 : 16 / 9, backgroundColor: COLORS.projectDetailAssetCardBg }} onClick={() => setPlayingVideo(resolved)}>
                      <UniversalMedia media={resolved} className="w-full h-full object-cover opacity-60 group-hover:opacity-100 transition-opacity" autoPlayInView={false} />
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="w-12 h-12 rounded-full bg-black/50 backdrop-blur-md flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity border border-white/20">
                          <Play fill="white" size={16} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

      </div>

      <ProjectTicker project={project} />

      <div className="max-w-page-pad mx-auto px-6">
        <div className="mt-20 md:mt-32 pt-10 md:pt-16 border-t border-white/10">
          {related.length > 0 ? (
            <>
              <div className="flex items-end justify-between mb-6 md:mb-10">
                <h2 className="text-2xl md:text-4xl font-bold tracking-tight">Related Work</h2>
                <PageLink href="/work" onNavigate={onAllProjects} className="text-sm text-white/50 hover:text-white transition-colors">All projects</PageLink>
              </div>
              <MasonryGrid projects={related} onSelect={onSelectProject} showCategory={false} details={false} />
            </>
          ) : (
            <div className="text-center">
              <div className="text-white/40 uppercase tracking-widest text-sm mb-4">Up Next</div>
              <button onClick={onAllProjects} className="text-3xl md:text-6xl font-bold transition-colors hover:text-[var(--upnext-hover)]" style={{ '--upnext-hover': COLORS.projectDetailUpNextHover }}>View All Projects</button>
            </div>
          )}
        </div>
      </div>
      <AnimatePresence>{playingVideo && <LightboxVideoPlayer video={playingVideo} onClose={() => setPlayingVideo(null)} />}</AnimatePresence>
    </motion.div>
  );
};

// --- DEDICATED ABOUT PAGE ---

const paragraphs = (text) => String(text || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

const AboutPage = ({ onNavigate }) => {
  // Independent from the home hero: set in About Page > About Page Background
  const aboutMedia = resolveHeroMedia(ABOUT_CMS.heroMedia);
  const aboutRef = useRef(null);
  const aboutY = useParallaxY(aboutRef, 0, 220, ['start start', 'end start']);
  const why = paragraphs(ABOUT_CMS.whyWeExist);
  const goal = paragraphs(ABOUT_CMS.ourGoal);
  // The goal is written as a lead-in, one short line, then the detail. The short line gets the big type.
  const intro = goal.length > 1 && goal[0].endsWith(':') ? goal[0] : '';
  const [goalLine, ...goalRest] = intro ? goal.slice(1) : goal;
  const [message, ...messageRest] = paragraphs(ABOUT_CMS.founder.message);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ backgroundColor: COLORS.aboutPageBg }}>
      {/* Opening: headline sits at the bottom of a full-height frame, like the home page */}
      <section ref={aboutRef} className="relative overflow-hidden min-h-[86svh] md:min-h-screen flex items-end pt-36 pb-14 md:pb-20 px-6" style={{ backgroundColor: COLORS.aboutHeroSectionBg }}>
        {aboutMedia && (
          <>
            <motion.div className="absolute inset-0 z-0" style={{ y: aboutY, scale: 1.06 }}>
              <UniversalMedia media={aboutMedia} className="hero-media w-full h-full object-cover" autoPlayInView={true} waitForBuffer />
            </motion.div>
            <div className="absolute inset-0 z-10 pointer-events-none" style={{ background: `linear-gradient(to top, ${COLORS.aboutPageBg} 0%, rgba(5,5,5,0.72) 38%, rgba(0,0,0,0.12) 100%), rgba(10,10,10,0.1)` }} />
          </>
        )}
        <div className="relative z-20 w-full max-w-page mx-auto grid md:grid-cols-12 gap-x-6 gap-y-7 items-end">
          <RiseText as="h1" text={ABOUT_CMS.heroTitle} delay={0.12} className="md:col-span-8 text-[2.6rem] md:text-6xl lg:text-7xl font-bold tracking-tighter leading-[1.05]" />
          <p className="md:col-span-4 lg:col-span-3 lg:col-start-10 text-base md:text-lg text-white/75 leading-relaxed seq" style={{ '--d': '700ms' }}>{ABOUT_CMS.heroSubtitle}</p>
        </div>
      </section>

      {why.length > 0 && (
        <section className="px-6 pt-20 md:pt-40 pb-10 md:pb-16">
          <div className="max-w-page mx-auto grid md:grid-cols-12 gap-x-6 gap-y-6">
            <div className="md:col-span-4"><RiseText text="Why we exist" className="md:sticky md:top-32 text-2xl md:text-3xl font-semibold tracking-tight" /></div>
            <div className="md:col-span-8">
              <LitText text={why[0]} className="text-[1.65rem] md:text-5xl font-semibold tracking-tight leading-[1.25] md:leading-[1.18]" />
              {why.slice(1).map((p, i) => <Reveal key={i}><p className="mt-8 md:mt-12 text-base md:text-xl text-white/70 leading-relaxed max-w-2xl">{p}</p></Reveal>)}
            </div>
          </div>
        </section>
      )}

      {goalLine && (
        <section className="px-6 py-20 md:py-36">
          <div className="max-w-page mx-auto">
            <RiseText text={intro ? intro.replace(/:$/, '') : 'Our goal'} className="text-2xl md:text-3xl font-semibold tracking-tight mb-5 md:mb-8" />
            <LitText text={goalLine} className="text-[2.6rem] md:text-7xl lg:text-8xl font-bold tracking-tighter leading-[1.05] max-w-[14em]" />
            {goalRest.length > 0 && (
              <div className="mt-10 md:mt-16 grid md:grid-cols-12 gap-x-6 gap-y-5">
                {goalRest.map((p, i) => <Reveal key={i} delay={i * 0.1} className={`md:col-span-4 ${i % 2 === 0 ? 'md:col-start-5' : ''}`}><p className="text-base md:text-lg text-white/70 leading-relaxed">{p}</p></Reveal>)}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Founder: the photo stays in view while the message scrolls past */}
      <section className="px-6 py-16 md:py-32">
        <div className="max-w-page mx-auto grid md:grid-cols-12 gap-x-6 gap-y-10">
          <div className="md:col-span-5">
            <div className="md:sticky md:top-28">
              <DriftImage src={ABOUT_CMS.founder.image} alt={ABOUT_CMS.founder.name} ratio="4 / 5" className="rounded-[8px] md:max-h-[calc(100vh-9rem)] w-full" />
            </div>
          </div>
          <div className="md:col-span-6 md:col-start-7 md:py-10">
            <RiseText text={ABOUT_CMS.founder.name} className="text-4xl md:text-6xl font-bold tracking-tight leading-none" />
            <p className="mt-3 md:mt-4 text-white/60 text-base md:text-lg">{ABOUT_CMS.founder.title}</p>
            <LitText as="blockquote" text={message} className="mt-10 md:mt-20 text-2xl md:text-4xl font-semibold tracking-tight leading-[1.3] md:leading-[1.22]" />
            {messageRest.map((p, i) => <Reveal key={i}><p className="mt-6 md:mt-9 text-base md:text-xl text-white/70 leading-relaxed">{p}</p></Reveal>)}
            <MagneticButton variant="secondary" className="mt-10 md:mt-14" onClick={() => onNavigate('contact')}>Get in touch</MagneticButton>
          </div>
        </div>
      </section>

      {ABOUT_CMS.showCollective !== false && TEAM.length > 0 && (
      <section className="py-32 px-6">
        <div className="max-w-page mx-auto">
          <h2 className="text-4xl md:text-6xl font-bold tracking-tight mb-16">{ABOUT_CMS.collectiveTitle || 'The Collective'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {TEAM.map(member => (
              <div key={member.id} className="group" style={{ '--team-social-hover': COLORS.teamSocialHover }}>
                <div className="aspect-square rounded-[8px] overflow-hidden mb-6 border border-white/5" style={{ backgroundColor: COLORS.projectCardBg }}>
                  <SafeImage src={member.image} alt={member.name} sizes="(max-width: 767px) 50vw, 25vw" className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 grayscale group-hover:grayscale-0" />
                </div>
                <h4 className="text-2xl font-bold mb-1">{member.name}</h4>
                <p className="text-sm uppercase tracking-widest font-medium mb-4" style={{ color: COLORS.teamRoleColor }}>{member.role}</p>
                <p className="text-white/60 text-sm leading-relaxed mb-6">{member.bio}</p>
                <div className="flex gap-4 opacity-50 group-hover:opacity-100 transition-opacity">
                  {member.socials?.includes('instagram') && <span><Instagram size={18} /></span>}
                  {member.socials?.includes('twitter') && <span><Twitter size={18} /></span>}
                  {member.socials?.includes('linkedin') && <span><Linkedin size={18} /></span>}
                  {member.socials?.includes('vimeo') && <span><Play size={18} /></span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      <ClosingCTA title="Ready to elevate your brand?" onStart={() => onNavigate('start')} />
    </motion.div>
  );
};

// --- FORMS & PAGES ---

// Encodes a FormData object the way Netlify Forms expects it (application/x-www-form-urlencoded).
const encodeForNetlify = (formData) => {
  const params = new URLSearchParams();
  for (const [key, value] of formData.entries()) params.append(key, value);
  return params.toString();
};

// Shown right above the send button, so a failed send is never missed.
const FormError = ({ children }) => (
  <p role="alert" className="text-red-400 text-sm leading-relaxed">
    {children || <>That didn't send. Please try again, or email us at <a className="underline" href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.</>}
  </p>
);

// Netlify Forms accepts one file per field and 8MB per submission, so each chosen
// file goes in its own field (all listed in the hidden form in index.html).
const FILE_FIELDS = ['attachments', 'attachments2', 'attachments3', 'attachments4', 'attachments5'];
const MAX_UPLOAD = 7.5 * 1024 * 1024; // leaves room for the rest of the form
const FORM_SERVICES = ['motion', 'brand', 'event', 'music', 'campaign', 'other'];

const StartProjectPage = ({ onBack, onHome }) => {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [fileError, setFileError] = useState('');
  const [fileNames, setFileNames] = useState([]);
  const [selectedService, setSelectedService] = useState(() => {
    const wanted = new URLSearchParams(window.location.search).get('service');
    return FORM_SERVICES.includes(wanted) ? wanted : '';
  });
  const [budget, setBudget] = useState('');
  const [showBrandFormModal, setShowBrandFormModal] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    // Uses the raw FormData (multipart/form-data) rather than the
    // urlencoded helper below — file inputs can't be represented as a
    // urlencoded string, and letting fetch set its own Content-Type header
    // (with the correct multipart boundary) is required for uploads to work.
    if (sending || fileError) return;
    const formData = new FormData(e.target);
    const files = formData.getAll('attachments').filter((f) => f.size > 0);
    formData.delete('attachments');
    files.forEach((f, i) => formData.append(FILE_FIELDS[i], f));
    setSending(true);
    setError(false);
    fetch('/', {
      method: 'POST',
      body: formData,
    })
      .then((r) => { if (!r.ok) throw new Error(`Form returned ${r.status}`); setSubmitted(true); window.scrollTo(0, 0); })
      .catch(() => setError(true))
      .finally(() => setSending(false));
  };

  const pickFiles = (e) => {
    const files = Array.from(e.target.files || []);
    setFileNames(files.map((f) => f.name));
    if (files.length > FILE_FIELDS.length) setFileError(`Please choose up to ${FILE_FIELDS.length} files.`);
    else if (files.reduce((sum, f) => sum + f.size, 0) > MAX_UPLOAD) setFileError('These files are over 7.5MB together. Choose smaller ones, or paste a Google Drive or WeTransfer link in the description.');
    else setFileError('');
  };


  if (submitted) {
    return (
      <div className="min-h-screen pt-32 pb-24 px-6 flex flex-col items-center justify-center">
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-center">
          <CheckCircle2 size={80} className="mx-auto mb-8" style={{ color: COLORS.contactSuccessIcon }} />
          <h1 className="text-5xl font-bold mb-4">Brief Received.</h1>
          <p className="text-white/60 mb-8 max-w-md mx-auto">Thank you for reaching out. A producer from GB Studios will review your requirements and contact you within 24 hours.</p>
          <MagneticButton onClick={onHome}>Return Home</MagneticButton>
        </motion.div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="min-h-screen pt-32 pb-24 px-6 max-w-4xl mx-auto">
      <button onClick={onBack} className="mb-12 flex items-center gap-2 text-white/60 hover:text-white transition-colors seq"><ChevronLeft size={20} /> Back</button>

      <h1 className="text-5xl md:text-6xl font-bold tracking-tight mb-4"><span className="seq-mask"><span style={{ '--d': '100ms' }}>Start a Project</span></span></h1>
      <p className="text-white/60 text-lg mb-12 seq" style={{ '--d': '320ms' }}>Fill out the details below to give us an understanding of your needs. The more information, the better.</p>

      <form name="project-brief" data-netlify="true" netlify-honeypot="bot-field" onSubmit={handleSubmit} className="space-y-12 seq" style={{ '--form-input-bg': COLORS.formInputBg, '--form-focus-border': COLORS.formInputFocusBorder }}>
        <input type="hidden" name="form-name" value="project-brief" />
        <p className="hidden"><label>Don't fill this out: <input name="bot-field" /></label></p>

        <div className="space-y-6">
          <h3 className="text-2xl font-semibold border-b border-white/10 pb-4">01. Personal Information</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div><label htmlFor="f-fullName" className="block text-sm font-medium text-white/70 mb-2">Full Name</label><input id="f-fullName" required name="fullName" type="text" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-company" className="block text-sm font-medium text-white/70 mb-2">Company / Organization</label><input id="f-company" name="company" type="text" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-email" className="block text-sm font-medium text-white/70 mb-2">Email Address</label><input id="f-email" required name="email" type="email" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-phone" className="block text-sm font-medium text-white/70 mb-2">Phone Number</label><input id="f-phone" name="phone" type="tel" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
          </div>
        </div>

        <div className="space-y-6">
          <h3 className="text-2xl font-semibold border-b border-white/10 pb-4">02. Project Details</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="f-service" className="block text-sm font-medium text-white/70 mb-2">Primary Service Needed</label>
              <select id="f-service" required name="service" value={selectedService} onChange={(e) => { setSelectedService(e.target.value); if (e.target.value === 'brand' && budget === '<500') setBudget(''); }} className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors appearance-none">
                <option value="">Select a service...</option>
                <option value="motion">Motion Design / Reels</option>
                <option value="brand">Brand Identity</option>
                <option value="event">Event Visuals</option>
                <option value="music">Music Covers</option>
                <option value="campaign">Campaign Visuals</option>
                <option value="other">Other / Multi-disciplinary</option>
              </select>
              {selectedService === 'brand' && SITE.brandIdentityFormUrl && (
                <button
                  type="button"
                  onClick={() => setShowBrandFormModal(true)}
                  className="mt-3 w-full flex items-center justify-between gap-3 rounded-lg border border-white/10 px-4 py-3 text-sm text-left transition-colors hover:border-[var(--brand-form-hover)]"
                  style={{ backgroundColor: COLORS.formInputBg, '--brand-form-hover': COLORS.primaryButtonBg }}
                >
                  <span>Brand Identity projects use a dedicated intake form — click to fill it out</span>
                  <ArrowUpRight size={16} className="flex-shrink-0" />
                </button>
              )}
            </div>
            <div>
              <label htmlFor="f-budget" className="block text-sm font-medium text-white/70 mb-2">Estimated Budget Range</label>
              <select id="f-budget" name="budget" value={budget} onChange={(e) => setBudget(e.target.value)} className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors appearance-none">
                <option value="">Select budget...</option>
                <option value="<500" disabled={selectedService === 'brand'} style={selectedService === 'brand' ? { color: '#6b7280', textDecoration: 'line-through' } : undefined}>Less than $500{selectedService === 'brand' ? ' (not available for Brand Identity)' : ''}</option>
                <option value="500-1000">$500 – $1,000</option>
                <option value="1000-1500">$1,000 – $1,500</option>
                <option value="1500-2000">$1,500 – $2,000</option>
                <option value="2000-5000">$2,000 – $5,000</option>
                <option value="5000+">Above $5,000</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="f-description" className="block text-sm font-medium text-white/70 mb-2">Project Description</label>
              <textarea id="f-description" required name="description" rows={5} placeholder="Tell us about the project goals, target audience, and specific deliverables..." className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors"></textarea>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <h3 className="text-2xl font-semibold border-b border-white/10 pb-4">03. Assets & Additional Info</h3>
          <div>
            <label className="block text-sm font-medium text-white/70 mb-2">Attach Files / Brief (Optional)</label>
            <label htmlFor="attachments" className="w-full border-2 border-dashed border-white/20 rounded-lg p-8 flex flex-col items-center justify-center text-white/50 text-sm text-center cursor-pointer hover:border-white/40 transition-colors" style={{ backgroundColor: COLORS.formInputBg }}>
              {fileNames.length > 0 ? (
                <span className="text-white">{fileNames.join(', ')}</span>
              ) : (
                <span>Click to attach files (briefs, references, mockups — up to 5 files, 7.5MB total)</span>
              )}
              <input
                id="attachments"
                type="file"
                name="attachments"
                multiple
                className="hidden"
                onChange={pickFiles}
              />
            </label>
            {fileError && <div className="mt-3"><FormError>{fileError}</FormError></div>}
          </div>
          <div>
            <label className="block text-sm font-medium text-white/70 mb-2">Preferred Contact Method</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="contactMethod" value="email" defaultChecked style={{ accentColor: COLORS.formRadioAccent }} /> Email</label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="radio" name="contactMethod" value="phone" style={{ accentColor: COLORS.formRadioAccent }} /> Phone</label>
            </div>
          </div>
        </div>

        {error && <FormError />}
        <button type="submit" disabled={sending} className="w-full py-5 rounded-[4px] font-bold text-lg tracking-wide hover:opacity-90 disabled:opacity-60 disabled:cursor-wait transition-opacity text-white" style={{ backgroundImage: `linear-gradient(to right, ${COLORS.startFormSubmitGradientFrom}, ${COLORS.startFormSubmitGradientVia}, ${COLORS.startFormSubmitGradientTo})` }}>{sending ? 'Sending…' : 'Submit Project Brief'}</button>
      </form>

      <AnimatePresence>
        {showBrandFormModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center px-6 bg-black/70 backdrop-blur-sm"
            onClick={() => setShowBrandFormModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.95, opacity: 0 }}
              className="max-w-md w-full rounded-[8px] border border-white/10 p-8 text-center"
              style={{ backgroundColor: COLORS.contactFormCardBg }}
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-xl font-bold mb-3">One more step</h3>
              <p className="text-white/60 text-sm leading-relaxed mb-8">
                You're about to open our Brand Identity intake form in a new tab. Come back to this tab afterward to finish and submit your project brief here.
              </p>
              <div className="flex flex-col gap-3">
                <a
                  href={SITE.brandIdentityFormUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowBrandFormModal(false)}
                  className="w-full py-3 rounded-lg font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ backgroundColor: COLORS.primaryButtonBg }}
                >
                  OK, take me there
                </a>
                <button
                  type="button"
                  onClick={() => setShowBrandFormModal(false)}
                  className="w-full py-3 rounded-lg font-medium text-white/60 hover:text-white transition-colors"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

const ContactPage = ({ onBack }) => {
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (sending) return;
    const formData = new FormData(e.target);
    setSending(true);
    setError(false);
    fetch('/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encodeForNetlify(formData),
    })
      .then((r) => { if (!r.ok) throw new Error(`Form returned ${r.status}`); setSent(true); })
      .catch(() => setError(true))
      .finally(() => setSending(false));
  };


  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="min-h-screen" style={{ background: ENDING_GRADIENT }}>
    <div className="pt-32 pb-24 px-6 max-w-page-pad mx-auto flex flex-col md:flex-row gap-16">
      <div className="w-full md:w-1/2">
        <button onClick={onBack} className="mb-12 flex items-center gap-2 text-white/60 hover:text-white transition-colors seq"><ChevronLeft size={20} /> Back</button>
        <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6"><span className="seq-mask"><span style={{ '--d': '100ms' }}>Let's talk.</span></span></h1>
        <p className="text-xl text-white/60 mb-12 seq" style={{ '--d': '320ms' }}>Whether you have a general inquiry or just want to say hello, we'd love to hear from you.</p>

        <div className="space-y-8">
          <div>
            <div className="text-sm font-medium text-white/40 uppercase tracking-widest mb-1">Email</div>
            <a href={`mailto:${SITE.contactEmail}`} className="text-xl md:text-2xl font-light transition-colors hover:text-[var(--contact-email-hover)]" style={{ '--contact-email-hover': COLORS.contactEmailHover }}>{SITE.contactEmail}</a>
          </div>
          <div>
            <div className="text-sm font-medium text-white/40 uppercase tracking-widest mb-1">Social</div>
            <div className="flex gap-4 mt-2" style={{ '--contact-icon-hover': COLORS.contactSocialIconHoverBg }}>
              {SOCIAL_LINKS.filter(({ key }) => socialUrl(key)).map(({ key, label, Icon }) => (
                <SocialLink key={key} href={socialUrl(key)} aria-label={label} className="w-10 h-10 rounded-full flex items-center justify-center transition-colors hover:bg-[var(--contact-icon-hover)]" style={{ backgroundColor: COLORS.contactSocialIconBg }}><Icon size={18} /></SocialLink>
              ))}
            </div>
          </div>
          {whatsappUrl() && <div><MagneticButton variant="secondary" className="mt-4" onClick={() => window.open(whatsappUrl(), '_blank', 'noopener')}>Chat on WhatsApp</MagneticButton></div>}
        </div>
      </div>

      <div className="w-full md:w-1/2 p-8 md:p-12 rounded-[8px] border border-white/5" style={{ backgroundColor: COLORS.contactFormCardBg }}>
        {sent ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-12">
            <CheckCircle2 size={56} className="mb-6" style={{ color: COLORS.contactSuccessIcon }} />
            <h3 className="text-2xl font-bold mb-2">Message sent.</h3>
            <p className="text-white/60">We'll get back to you shortly.</p>
          </div>
        ) : (
          <form name="contact" data-netlify="true" netlify-honeypot="bot-field" onSubmit={handleSubmit} className="space-y-6" style={{ '--form-input-bg': COLORS.formInputBg, '--form-focus-border': COLORS.formInputFocusBorder }}>
            <input type="hidden" name="form-name" value="contact" />
            <p className="hidden"><label>Don't fill this out: <input name="bot-field" /></label></p>
            <div><label htmlFor="f-name" className="block text-sm font-medium text-white/70 mb-2">Name</label><input id="f-name" required name="name" type="text" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-email" className="block text-sm font-medium text-white/70 mb-2">Email</label><input id="f-email" required name="email" type="email" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-subject" className="block text-sm font-medium text-white/70 mb-2">Subject</label><input id="f-subject" required name="subject" type="text" className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors" /></div>
            <div><label htmlFor="f-message" className="block text-sm font-medium text-white/70 mb-2">Message</label><textarea id="f-message" required name="message" rows={4} className="w-full bg-[var(--form-input-bg)] border border-white/10 rounded-lg px-4 py-3 text-white focus:outline-none focus:border-[var(--form-focus-border)] transition-colors"></textarea></div>
            {error && <FormError />}
            <button type="submit" disabled={sending} className="w-full py-4 disabled:opacity-60 disabled:cursor-wait text-black font-bold rounded-[4px] transition-colors bg-white hover:bg-[var(--send-hover)] hover:text-white" style={{ '--send-hover': COLORS.contactSendButtonHoverBg }}>{sending ? 'Sending…' : 'Send Message'}</button>
          </form>
        )}
      </div>
    </div>
    </motion.div>
  );
};

// --- ROOT APP ---

const App = () => {
  // The first screen comes from the address the visitor opened (see parseLocation).
  const [initialLoc] = useState(parseLocation);
  const initialSlides = initialLoc.route === 'project' && opensAsSlides(initialLoc.project);
  // Page shown behind it: the one it was opened from if known, otherwise All Work.
  const [behind] = useState(() => (initialSlides ? parseLocation(window.history.state?.behind || '/work') : initialLoc));
  const [currentRoute, setCurrentRoute] = useState(behind.route);
  const [selectedProject, setSelectedProject] = useState(behind.project);
  const [workCategory, setWorkCategory] = useState(behind.category);
  // A slides project opens as a full-screen viewer on top of whatever page you're on,
  // but still gets its own address (/projects/<name>).
  const [slidesProject, setSlidesProject] = useState(initialSlides ? initialLoc.project : null);
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Curtain-reveal footer: the footer sits fixed behind the page and is uncovered as
  // the page scrolls away. If the footer is taller than the screen it just scrolls normally.
  const footerRef = useRef(null);
  const [footerH, setFooterH] = useState(0);
  const [vh, setVh] = useState(typeof window !== 'undefined' ? window.innerHeight : 800);
  const reduceFooter = useReducedMotion();
  useEffect(() => {
    const el = footerRef.current;
    if (!el) return;
    const measure = () => { setFooterH(el.offsetHeight); setVh(window.innerHeight); };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => { ro.disconnect(); window.removeEventListener('resize', measure); };
  }, []);
  const curtain = !reduceFooter && footerH > 0 && footerH <= vh;
  // How far the footer has been uncovered (0 to 1): drives a small rise of the big logo
  const { scrollY: pageScrollY } = useScroll();
  const footerLogoY = useTransform(pageScrollY, (v) => {
    if (!curtain) return 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const reveal = Math.min(1, Math.max(0, 1 - (max - v) / footerH));
    return (1 - reveal) * 70;
  });

  const [navHidden, setNavHidden] = useState(false);
  const lastY = useRef(0);
  useEffect(() => {
    // Nav shows at the very top and whenever you scroll up the page, and tucks
    // away while you scroll down.
    const handleScroll = () => {
      const y = Math.max(0, window.scrollY);
      setScrolled(y > 50);
      const dy = y - lastY.current;
      if (y < 24) setNavHidden(false);
      else if (dy > 6) setNavHidden(true);
      else if (dy < -6) setNavHidden(false);
      if (Math.abs(dy) > 6 || y < 24) lastY.current = y;
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // index.html ships a static default favicon link. If an editor has
  // uploaded a custom one via Decap (content/site.json -> favicon), swap
  // the tag's href on load so the browser tab icon reflects it — no build
  // step required, just a small runtime DOM update.
  useEffect(() => {
    if (!SITE.favicon) return;
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    const icon = Array.isArray(SITE.favicon) ? SITE.favicon[0] : SITE.favicon;
    // The uploaded icon can be hundreds of KB; a browser tab only needs a small copy
    link.removeAttribute('type');
    link.href = canOptimize(icon) ? `/.netlify/images?url=${encodeURIComponent(icon)}&w=96&fm=png` : icon;
  }, []);

  const applyLocation = (route, project = null, category = 'All') => {
    if (route === 'project' && project && opensAsSlides(project)) {
      // Slides projects: open the viewer and keep the current page behind it
      setSlidesProject(project);
      setMobileMenuOpen(false);
      return;
    }
    setSlidesProject(null);
    setSelectedProject(project);
    setWorkCategory(category);
    setCurrentRoute(route);
    setMobileMenuOpen(false);
  };
  const navigate = (route, project = null, category = 'All') => {
    const path = pathFor(route, project, category);
    const here = window.location.pathname + window.location.search;
    // Slides projects open as an overlay on the current page (no page load)
    if (route === 'project' && project && opensAsSlides(project)) {
      if (here !== path) { saveScroll(); window.history.pushState({ gb: true, k: newKey(), i: (window.history.state?.i || 0) + 1, behind: here, filter: window.history.state?.filter }, '', path); }
      applyLocation(route, project, category);
      return;
    }
    setMobileMenuOpen(false);
    if (here === path && !slidesProject) { toTop(true); return; } // already on this page
    goTo(path);
  };
  // Closing goes back one step, to the page it was opened from (so the X and the back button agree).
  // Opened from a shared link -> nothing to go back to, so it just shows the page behind (All Work).
  const openSlides = (project) => navigate('project', project);
  const closeSlides = () => {
    if (canGoBack()) { window.history.back(); return; }
    stampEntry(pathFor(currentRoute, selectedProject, workCategory));
    setSlidesProject(null);
  };

  // "Next project" inside the viewer: swap in place and update the address without
  // adding a history step, so Close / Back still returns to where the visitor was.
  const slidesList = PROJECTS.filter(opensAsSlides);
  const nextSlides = slidesProject && slidesList.length > 1
    ? slidesList[(slidesList.findIndex((p) => p.slug === slidesProject.slug) + 1) % slidesList.length] : null;
  const showNextSlides = () => {
    window.history.replaceState(window.history.state, '', pathFor('project', nextSlides));
    setSlidesProject(nextSlides);
  };

  // Back / forward buttons: show whatever the address now says.
  useEffect(() => {
    stampEntry(initialLoc.unknown ? '/' : initialLoc.route === 'work' ? pathFor('work', null, initialLoc.category) : undefined);
    restoreScroll();
    // Reloaded with a project open on top: closing it must still find the old scroll spot
    let reopened = initialSlides;
    const onPop = () => {
      const l = parseLocation();
      applyLocation(l.route, l.project, l.category);
      if (reopened && !(l.route === 'project' && opensAsSlides(l.project))) { reopened = false; restoreScroll(true); }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Browser tab title follows the page
  useEffect(() => {
    document.title = slidesProject ? `${slidesProject.title} — GB Studios`
      : currentRoute === 'project' && selectedProject ? `${selectedProject.title} — GB Studios`
      : currentRoute === 'work' ? workTitle(parseLocation().category)
      : PAGE_TITLES[currentRoute] || PAGE_TITLES.home;
  }, [currentRoute, selectedProject, slidesProject]);

  // Nav logo: always back to the top of the home page, from anywhere on the site.
  // Already on home -> smooth scroll up. Elsewhere -> switch to home, then jump to
  // the top once the old page has faded out (see onExitComplete below).
  const toTop = (smooth) => {
    try { if (window.__lenis) { window.__lenis.scrollTo(0, smooth ? { duration: 1.2 } : { immediate: true }); return; } } catch (e) {}
    window.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
  };
  const goHomeTop = () => {
    if (currentRoute === 'home') { setMobileMenuOpen(false); toTop(true); return; }
    navigate('home');
  };

  // Every page change starts at the top. Runs before the new page is painted,
  // so you never see the new page flash at the old scroll position.
  const pageKey = currentRoute === 'project' ? `project-${selectedProject?.slug || ''}`
    : currentRoute;
  const onWork = currentRoute === 'work';
  const firstPage = useRef(true);
  useLayoutEffect(() => {
    if (firstPage.current) { firstPage.current = false; return; }
    toTop(false);
  }, [pageKey]);

  return (
    <SlidesContext.Provider value={openSlides}>
    <div className="min-h-screen text-white font-sans page-clip" style={{ backgroundColor: COLORS.pageBackground }}>
      <style>{`::selection { background-color: ${COLORS.textSelectionBackground}; color: #fff; }`}</style>
      {/* Floating glass nav: a wide, softly translucent bar with slightly rounded
          corners. Desktop layout is logo | links (centred) | Start Project button. */}
      <nav className={`fixed top-3 md:top-5 left-0 right-0 z-50 flex justify-center px-4 md:px-6 pointer-events-none transition-transform duration-500 ease-[cubic-bezier(0.4,0,0.2,1)] ${navHidden && !mobileMenuOpen ? '-translate-y-[160%]' : 'translate-y-0'}`}>
      <div className={`pointer-events-auto w-full max-w-page flex justify-between items-center md:grid md:grid-cols-[1fr_auto_1fr] rounded-md border px-5 md:px-4 py-3 md:py-4 backdrop-blur-xl backdrop-saturate-150 transition-all duration-500 ${scrolled ? 'bg-black/30 border-white/10' : 'bg-black/15 border-white/10'}`}>
        <PageLink href="/" onNavigate={goHomeTop} aria-label="GB Studios home" className="cursor-pointer justify-self-start"><Logo variant="nav" /></PageLink>

        <div className="hidden md:flex items-center gap-8 text-sm font-medium" style={{ '--nav-active': COLORS.navLinkActive }}>
          <PageLink href="/" onNavigate={goHomeTop} className={`group hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'home' ? 'text-[var(--nav-active)]' : ''}`}><RollLabel>Home</RollLabel></PageLink>
          <PageLink href="/work" onNavigate={() => navigate('work')} className={`group hover:text-[var(--nav-active)] transition-colors ${onWork ? 'text-[var(--nav-active)]' : ''}`}><RollLabel>Work</RollLabel></PageLink>
          <PageLink href="/about" onNavigate={() => navigate('about')} className={`group hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'about' ? 'text-[var(--nav-active)]' : ''}`}><RollLabel>About</RollLabel></PageLink>
          <PageLink href="/contact" onNavigate={() => navigate('contact')} className={`group hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'contact' ? 'text-[var(--nav-active)]' : ''}`}><RollLabel>Contact</RollLabel></PageLink>
        </div>

        <div className="hidden md:flex justify-end">
          <GradientCTA onClick={() => navigate('start')} className="px-6 py-3 min-w-[160px]" />
        </div>

        <button className="md:hidden relative z-50" aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
          {mobileMenuOpen ? <X size={28} /> : <Menu size={28} />}
        </button>
      </div>
      </nav>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="fixed inset-x-0 top-0 h-[100dvh] overflow-y-auto z-40 flex flex-col items-end text-right justify-start pt-24 pb-[calc(2rem+env(safe-area-inset-bottom))] gap-0 px-8 text-2xl font-semibold" style={{ backgroundColor: COLORS.navMobileMenuBg, '--nav-active': COLORS.navLinkActive }}>
            <PageLink href="/" onNavigate={goHomeTop} className={`block w-full py-5 text-right border-b border-white/15 hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'home' ? 'text-[var(--nav-active)]' : ''}`}>Home</PageLink>
            <PageLink href="/work" onNavigate={() => navigate('work')} className={`block w-full py-5 text-right border-b border-white/15 hover:text-[var(--nav-active)] transition-colors ${onWork ? 'text-[var(--nav-active)]' : ''}`}>Work</PageLink>
            <PageLink href="/about" onNavigate={() => navigate('about')} className={`block w-full py-5 text-right border-b border-white/15 hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'about' ? 'text-[var(--nav-active)]' : ''}`}>About</PageLink>
            <PageLink href="/contact" onNavigate={() => navigate('contact')} className={`block w-full py-5 text-right hover:text-[var(--nav-active)] transition-colors ${currentRoute === 'contact' ? 'text-[var(--nav-active)]' : ''}`}>Contact</PageLink>
            {/* Pushed to the bottom of the screen, within thumb reach */}
            <div className="w-full mt-auto pt-10">
              <GradientCTA onClick={() => navigate('start')} className="w-full px-8 py-4 text-center" />
              <div className="flex justify-start gap-2.5 mt-5">
                {[
                  ...SOCIAL_LINKS.map(({ key, label, Icon }) => ({ label, Icon, href: socialUrl(key) })),
                  { label: 'WhatsApp', Icon: WhatsAppIcon, href: whatsappUrl() },
                  { label: 'Email', Icon: Mail, href: SITE.contactEmail && `mailto:${SITE.contactEmail}` },
                ].filter(({ href }) => href).map(({ label, Icon, href }) => (
                  <a key={label} href={href} aria-label={label} {...(href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
                    className="w-10 h-10 rounded-full border border-white/15 bg-white/5 flex items-center justify-center text-white/80 active:bg-white/15 hover:text-white transition-colors">
                    <Icon size={17} />
                  </a>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="relative z-10" style={{ backgroundColor: COLORS.pageBackground, marginBottom: curtain ? footerH : 0 }}>
        {/* Page switching. Pages used to wait for the old page's fade-out to finish
            before the new one was even created (AnimatePresence mode="wait"). On
            phones that fade-out sometimes never reported "done", most often when
            leaving the long home page (View all projects, project cards), so the
            new page never appeared until a refresh. Now the new page is shown
            straight away and fades in with a plain CSS animation, so nothing can
            hold it back. */}
        <div key={pageKey} className="page-enter">
          {currentRoute === 'home' && (
            <>
              <Hero onNavigate={navigate} />
              <BrandTicker />
              <WorkSection limit={6} onViewAll={(cat) => navigate('work', null, cat)} onProjectSelect={(p) => navigate('project', p)} />
              <ProcessSection />
              <PushingBoundariesSection />
              <TestimonialsMarquee />
              <ClosingCTA title="Got something coming up?" onStart={() => navigate('start')} />
            </>
          )}
          {currentRoute === 'work' && <WorkSection standalone initialCategory={workCategory} onProjectSelect={(p) => navigate('project', p)} />}
          {currentRoute === 'about' && <AboutPage onNavigate={navigate} />}
          {currentRoute === 'project' && <ProjectDetailPage project={selectedProject} onBack={() => goBack(pathFor('work', null, selectedProject?.category))} onAllProjects={() => navigate('work')} onSelectProject={(p) => navigate('project', p)} />}
          {currentRoute === 'start' && <StartProjectPage onBack={() => goBack('/')} onHome={() => navigate('home')} />}
          {currentRoute === 'contact' && <ContactPage onBack={() => goBack('/')} />}
        </div>
        {currentRoute === 'work' && <ClosingCTA title="Like what you see?" onStart={() => navigate('start')} />}
        {currentRoute === 'project' && <ClosingCTA title="Want something like this?" onStart={() => navigate('start', null, selectedProject?.category)} />}
        {currentRoute === 'start' && <EndingBand />}
      </main>

      <footer
        ref={footerRef}
        className={`${curtain ? 'fixed bottom-0 inset-x-0 z-0' : 'relative z-10'} flex flex-col pt-10 md:pt-16 pb-8 px-6`}
        style={{ backgroundColor: COLORS.footerBg }}
      >
        <div className="order-2 md:order-1 w-full max-w-page mx-auto flex flex-row justify-between items-start gap-6 md:gap-10 md:pb-14 md:border-b border-white/10">
          <p className="text-white/50 text-xs md:text-sm leading-relaxed max-w-[11rem] md:max-w-sm">{SITE.footerBlurb}</p>
          <div className="flex gap-8 md:gap-16 text-sm whitespace-nowrap">
            <div>
              <h4 className="font-semibold mb-4 md:mb-6">Studio</h4>
              <ul className="space-y-3 text-white/60">
                <li><PageLink href="/" onNavigate={goHomeTop} className="line-link hover:text-white transition-colors">Home</PageLink></li>
                <li><PageLink href="/work" onNavigate={() => navigate('work')} className="line-link hover:text-white transition-colors">Work</PageLink></li>
                <li><PageLink href="/about" onNavigate={() => navigate('about')} className="line-link hover:text-white transition-colors">About</PageLink></li>
                <li><PageLink href="/contact" onNavigate={() => navigate('contact')} className="line-link hover:text-white transition-colors">Contact</PageLink></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold mb-4 md:mb-6">Connect</h4>
              <ul className="space-y-3 text-white/60">
                {SOCIAL_LINKS.filter(({ key }) => socialUrl(key)).map(({ key, label }) => (
                  <li key={key}><SocialLink href={socialUrl(key)} className="line-link hover:text-white transition-colors">{label}</SocialLink></li>
                ))}
                {whatsappUrl() && <li><SocialLink href={whatsappUrl()} className="line-link hover:text-white transition-colors">WhatsApp</SocialLink></li>}
                {SITE.contactEmail && <li><a href={`mailto:${SITE.contactEmail}`} className="line-link hover:text-white transition-colors">Email</a></li>}
              </ul>
            </div>
          </div>
        </div>

        <motion.div className="order-1 md:order-2 w-full max-w-page mx-auto pb-8 md:py-14" style={{ y: footerLogoY }}>
          <Logo variant="footer" />
        </motion.div>

        <div className="order-3 w-full max-w-page mx-auto flex flex-col md:flex-row justify-between items-center mt-10 md:mt-0 pt-6 border-t border-white/10 text-xs md:text-sm text-white/40">
          <p>&copy; {new Date().getFullYear()} GB Studios. All rights reserved.</p>
        </div>
      </footer>
      <CursorLabel />
      {/* No exit animation on purpose: after swapping projects inside the viewer it could wait
          forever for a fade-out and leave the page locked. Closing is instant instead. */}
      {slidesProject && <SlideViewer key="viewer" project={slidesProject} slides={getSlides(slidesProject)} onClose={closeSlides} nextProject={nextSlides} onNext={showNextSlides} onStart={() => navigate('start', null, slidesProject.category)} />}
    </div>
    </SlidesContext.Provider>
  );
};

export default App;
