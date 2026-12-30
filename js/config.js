/**
 * HorrorMedia Site Configuration
 */
window.SITE_CONFIG = {
  siteName: 'HorrorMedia',
  siteAccentWord: 'Media',
  tagline: 'Horror Movie Reviews · Ratings · Features',
  aboutText:
    'Your home for honest horror movie reviews, spoiler-free film critiques, cult classic deep dives, and late-night recommendations.',
  footerTagline: 'Honest horror movie reviews, cult cinema spotlights, and late-night recommendations.',
  copyrightOwner: 'HorrorMedia',

  // Content folder structure:
  //   posts/Image/       -> .png, .jpg, .jpeg files
  //   posts/Description/ -> matching .txt files
  postsFolder: 'posts',
  imageSubfolder: 'Image',
  descriptionSubfolder: 'Description',

  // Discovery mode: "auto" | "manifest" | "github-api"
  discoveryMode: 'github-api',

  // Optional GitHub repo override (auto-detected on *.github.io; set only for custom domains)
  github: {
    owner: '',
    repo: '',
    branch: ''
  },

  defaultTheme: 'dark',
  postsPerPage: 9,
  defaultCategory: 'Reviews',

  // Optional external social profile links (leave empty array if not needed)
  socialLinks: []
};
