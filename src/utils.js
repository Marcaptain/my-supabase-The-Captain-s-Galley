export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeExternalUrl(rawUrl) {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function extractYouTubeId(rawUrl) {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtu.be')) {
      return parsed.pathname.split('/').filter(Boolean)[0] || null;
    }
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') {
        return parts[1] || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function deriveThumbnailFromUrl(rawUrl) {
  const ytId = extractYouTubeId(rawUrl);
  if (ytId) {
    return `https://img.youtube.com/vi/${encodeURIComponent(ytId)}/hqdefault.jpg`;
  }
  return null;
}

export function getRecipeThumbnail(recipe) {
  return (
    sanitizeExternalUrl(recipe?.thumbnail_url) ||
    deriveThumbnailFromUrl(recipe?.url) ||
    null
  );
}

export function detectPlatform(rawUrl) {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return 'Web';
  try {
    const host = new URL(safe).hostname.toLowerCase();
    if (host.includes('tiktok.com')) return 'TikTok';
    if (host.includes('instagram.com') || host.includes('instagr.am')) return 'Instagram';
    if (host.includes('youtube.com') || host.includes('youtu.be')) return 'YouTube';
    if (host.includes('facebook.com') || host.includes('fb.watch')) return 'Facebook';
    if (host.includes('pinterest.')) return 'Pinterest';
    if (host.includes('reddit.com')) return 'Reddit';
    if (host.includes('twitter.com') || host.includes('x.com')) return 'X';
    if (host.includes('threads.net')) return 'Threads';
    return host.replace(/^www\./, '').split('.')[0].replace(/^./, (c) => c.toUpperCase()) || 'Web';
  } catch {
    return 'Web';
  }
}

export function platformBadgeClass(platform) {
  const p = String(platform ?? '').toLowerCase();
  if (p.includes('tiktok')) return 'platform-tiktok';
  if (p.includes('instagram')) return 'platform-instagram';
  if (p.includes('youtube')) return 'platform-youtube';
  if (p.includes('galley ai') || p.includes('ai')) return 'platform-ai';
  return '';
}

export function parseTagsInput(rawTags) {
  const parts = String(rawTags ?? '')
    .split(',')
    .map((t) => t.trim().toLowerCase().replace(/^#/, ''))
    .filter(Boolean);
  return Array.from(new Set(parts));
}

export function normalizeIngredientName(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(fresh|dried|chopped|minced|sliced|diced|large|small|medium|organic|extra|virgin)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isIngredientInPantry(ingredientName, pantryItems) {
  const target = normalizeIngredientName(ingredientName);
  if (!target) return false;
  return pantryItems.some((item) => {
    const pantryNorm = normalizeIngredientName(item.name);
    if (!pantryNorm) return false;
    return (
      pantryNorm === target ||
      pantryNorm.includes(target) ||
      target.includes(pantryNorm)
    );
  });
}

export function daysUntilDate(dateStr) {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  const [year, month, day] = parts;
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function getExpiryStatus(dateStr) {
  const days = daysUntilDate(dateStr);
  if (days === null) return { state: 'none', label: '', days: null };
  if (days < 0) {
    const ago = Math.abs(days);
    return {
      state: 'expired',
      label: ago === 1 ? 'Expired yesterday' : `Expired ${ago} days ago`,
      days,
    };
  }
  if (days === 0) return { state: 'soon', label: 'Expires today!', days: 0 };
  if (days === 1) return { state: 'soon', label: 'Expires tomorrow', days: 1 };
  if (days <= 3) return { state: 'soon', label: `Expires in ${days} days`, days };
  return { state: 'ok', label: `Exp: ${dateStr}`, days };
}

export function scaleQuantity(rawQty, factor = 1) {
  const text = String(rawQty ?? '').trim();
  if (!text || factor === 1) return text;

  const parseNumeric = (str) => {
    const mixed = str.match(/^(\d+)\s+(\d+)\/(\d+)$/);
    if (mixed) {
      const whole = Number(mixed[1]);
      const num = Number(mixed[2]);
      const den = Number(mixed[3]);
      return den ? whole + num / den : NaN;
    }
    const frac = str.match(/^(\d+)\/(\d+)$/);
    if (frac) {
      const num = Number(frac[1]);
      const den = Number(frac[2]);
      return den ? num / den : NaN;
    }
    if (/^\d+(\.\d+)?$/.test(str)) {
      return Number(str);
    }
    return NaN;
  };

  const formatNumeric = (val) => {
    const rounded = Math.round(val * 100) / 100;
    const whole = Math.floor(rounded + 1e-6);
    const rem = Math.round((rounded - whole) * 100) / 100;
    const knownFractions = [
      [0.25, '1/4'],
      [0.33, '1/3'],
      [0.5, '1/2'],
      [0.67, '2/3'],
      [0.75, '3/4'],
    ];
    for (const [f, label] of knownFractions) {
      if (Math.abs(rem - f) < 0.03) {
        return whole > 0 ? `${whole} ${label}` : label;
      }
    }
    if (Math.abs(rounded - Math.round(rounded)) < 0.02) {
      return String(Math.round(rounded));
    }
    return String(Number(rounded.toFixed(2)));
  };

  const numeric = parseNumeric(text);
  if (Number.isNaN(numeric)) return text;
  return formatNumeric(numeric * factor);
}
