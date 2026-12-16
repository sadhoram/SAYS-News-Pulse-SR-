import type { Story } from '../types/story';

export function resolveOriginalSourceUrl(story: Story): string {
  const rawUrl = story.sourceUrl?.trim();
  if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
    return rawUrl;
  }

  const domain = story.sourceDomain.trim().replace(/^https?:\/\//i, '');
  if (domain) {
    return `https://${domain}`;
  }

  return '';
}

export function formatGoogleChatPitch(story: Story): string {
  const cleanHeadline = story.headline
    .replace(/\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  const langTag = story.lang === 'TA' ? 'Tamil' : story.lang;
  const sourceTag =
    story.lang !== 'EN' ? `${story.source} (${langTag})` : story.source;
  const sourceUrl = resolveOriginalSourceUrl(story);

  if (sourceUrl) {
    return `*${cleanHeadline}*\nSource: ${sourceTag}\n${sourceUrl}`;
  }

  return `*${cleanHeadline}*\nSource: ${sourceTag}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback if clipboard API is restricted
    }
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
  } catch {
    return false;
  }
}

export async function copyPitchForGoogleChat(story: Story): Promise<boolean> {
  const snippet = formatGoogleChatPitch(story);
  return copyTextToClipboard(snippet);
}
