/** The title of a star as a name in the picture: without the article at its beginning. */
export const shortTitle = title => title.replace(/^The\s+(.)/i, (_, first) => first.toUpperCase());
