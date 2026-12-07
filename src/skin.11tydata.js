// The skin page is only written to the site when Kevin turns on
// Site settings → "Publish the skin page". Off by default. See CLAUDE.md §13.
module.exports = {
  eleventyComputed: {
    permalink: (data) => (data.cms && data.cms.settings && data.cms.settings.publish_skin ? "/skin/" : false),
  },
};
