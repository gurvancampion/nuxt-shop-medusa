// Store data goes into the agent markdown as is, so the characters that would end a link text or a table cell are escaped

export const escapeLinkText = (text: string) => text.replace(/[\\[\]]/g, '\\$&')

export const escapeTableCell = (text: string) => text.replace(/[\\|]/g, '\\$&').replace(/\s*\n\s*/g, ' ')
