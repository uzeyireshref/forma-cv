// Only generate explicit web and email targets. No request is made to the destination.
export function contactHref(field: string, input: string) {
  const value = input.trim()
  if (!value || /[\s\u0000-\u001f\\]/u.test(value)) return ''
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) && !/^https?:\/\//i.test(value)) return ''
  if (field === 'email') return /^[^@?#]+@[^@?#]+\.[^@?#.]+$/u.test(value) ? 'mailto:' + value : ''
  if (!['site', 'linkedin', 'project'].includes(field)) return ''
  if (field === 'project' && !/^https?:\/\//i.test(value)) return ''
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : 'https://' + value)
    if (!url.hostname.includes('.') || url.username || url.password || !/^https?:$/.test(url.protocol))
      return ''
    if (field === 'linkedin' && !/(^|\.)linkedin\.com$/i.test(url.hostname)) return ''
    return url.href
  } catch {
    return ''
  }
}
