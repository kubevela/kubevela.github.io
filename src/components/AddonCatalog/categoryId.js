// categoryId is a category's anchor on the catalog page; the navbar's Addons menu links to the same anchors.
module.exports = (category) => category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
