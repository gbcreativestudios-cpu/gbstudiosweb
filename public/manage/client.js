// Everything that is specific to this client's website. For another website, change this
// file (and the colours at the top of style.css); app.js stays the same.
window.SITE_ADMIN = {
  name: 'GB Studios',
  logo: '/uploads/gb-studios-logo.svg',
  loginVideo: '/uploads/for-web-1-.webm',
  // `k` is where the value lives in the content file. `at` is wording on the page that the
  // preview scrolls to when that box is being edited.
  pages: [
    {
      id: 'home', label: 'Home page', icon: 'home', file: 'content/site.json', preview: '/',
      groups: [
        { title: 'Top of the page', fields: [
          { k: 'hero.headline', label: 'Headline', type: 'text' },
          { k: 'hero.subheadline', label: 'Text under the headline', type: 'area' },
          { k: 'hero.alignment', label: 'Text position', type: 'select', options: [['bottom-left', 'Bottom left'], ['bottom-center', 'Bottom centre'], ['bottom-right', 'Bottom right'], ['center-left', 'Middle left'], ['center', 'Middle'], ['center-right', 'Middle right']] },
        ] },
        { title: 'Bottom of the page', fields: [{ k: 'footerBlurb', label: 'Footer text', type: 'text', at: 'footer' }] },
      ],
    },
    { id: 'projects', label: 'Projects', icon: 'grid', list: 'projects' },
    {
      id: 'about', label: 'About page', icon: 'user', file: 'content/about.json', preview: '/about',
      groups: [
        { title: 'Top of the page', fields: [
          { k: 'heroTitle', label: 'Headline', type: 'area' },
          { k: 'heroSubtitle', label: 'Short text', type: 'area' },
        ] },
        { title: 'Your story', fields: [
          { k: 'whyWeExist', label: 'Why we exist', type: 'area', at: 'Why we exist', hint: 'The first paragraph shows big. Leave an empty line between paragraphs.' },
          { k: 'ourGoal', label: 'Our goal', type: 'area', at: 'Our goal is simple', hint: 'First line: small heading. Second: the big sentence. The rest: normal text.' },
        ] },
        { title: 'Founder', fields: [
          { k: 'founder.image', label: 'Photo', type: 'image', at: '@founder.name' },
          { k: 'founder.name', label: 'Name', type: 'text', at: '@founder.name' },
          { k: 'founder.title', label: 'Job title', type: 'text', at: '@founder.name' },
          { k: 'founder.message', label: 'Message', type: 'area', at: '@founder.name' },
        ] },
      ],
    },
    { id: 'reviews', label: 'Reviews', icon: 'quote', list: 'reviews' },
    {
      id: 'contact', label: 'Contact details', icon: 'mail', file: 'content/site.json', preview: '/contact',
      groups: [
        { title: 'How people reach you', fields: [
          { k: 'contactEmail', label: 'Email', type: 'text' },
          { k: 'socials.whatsapp', label: 'WhatsApp number', type: 'text' },
        ] },
        { title: 'Social media', fields: [
          { k: 'socials.instagram', label: 'Instagram name', type: 'text' },
          { k: 'socials.twitter', label: 'X (Twitter) name', type: 'text' },
          { k: 'socials.linkedin', label: 'LinkedIn link', type: 'text' },
        ] },
      ],
    },
  ],
  lists: {
    projects: {
      folder: 'content/projects', one: 'project', title: 'title', subtitle: 'category', picture: 'cardMedia.media',
      preview: (slug) => `/projects/${slug}`, listPreview: '/work', filter: 'category',
      blank: { title: '', client: '', year: String(new Date().getFullYear()), category: '', openAs: 'slides', cardMedia: { media: '' }, bannerMedia: { media: '' }, slides: [], showOnHome: true },
      groups: [
        { title: 'Project', fields: [
          { k: 'title', label: 'Project name', type: 'text', required: true },
          { k: 'client', label: 'Client', type: 'text', half: true },
          { k: 'year', label: 'Year', type: 'text', half: true },
          { k: 'category', label: 'Category', type: 'select', from: 'content/categories', required: true, half: true },
          { k: 'industry', label: 'Industry', type: 'text', half: true },
          { k: 'showOnHome', label: 'Show on the home page', type: 'toggle' },
        ] },
        { title: 'Pictures', fields: [
          { k: 'cardMedia.media', label: 'Cover', type: 'image', required: true, hint: 'Shown in the project grid.', twin: 'bannerMedia.media' },
          { k: 'slides', label: 'Posters', type: 'images', when: (p) => p.openAs === 'slides', hint: 'People swipe through these when they open the project.' },
          { k: 'bannerMedia.media', label: 'Top banner', type: 'image', when: (p) => p.openAs !== 'slides' },
        ] },
        { title: 'The story', when: (p) => p.openAs !== 'slides', fields: [
          { k: 'content.problem', label: 'Problem', type: 'area', when: (p) => p.content?.problem !== undefined },
          { k: 'content.strategy', label: 'Strategy', type: 'area' },
          { k: 'content.solution', label: 'Solution', type: 'area', when: (p) => p.content?.solution !== undefined },
          { k: 'content.results', label: 'Results', type: 'area', when: (p) => p.content?.results !== undefined },
          { k: 'content.blocks', label: 'Pictures and text down the page', type: 'blocks' },
        ] },
      ],
    },
    reviews: {
      folder: 'content/testimonials', one: 'review', title: 'author', subtitle: 'role', picture: 'image', text: 'text',
      preview: () => '/', listPreview: '/', at: 'Clients Say',
      blank: { text: '', author: '', role: '', image: '', stars: 5 },
      groups: [{ title: 'Review', fields: [
        { k: 'text', label: 'What they said', type: 'area', required: true },
        { k: 'author', label: 'Name', type: 'text', required: true, half: true },
        { k: 'role', label: 'Role or company', type: 'text', half: true },
        { k: 'stars', label: 'Stars', type: 'stars' },
        { k: 'image', label: 'Photo or logo', type: 'image' },
      ] }],
    },
  },
};
