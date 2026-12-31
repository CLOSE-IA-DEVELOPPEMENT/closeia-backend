export interface EmailContent {
  /** Aperçu affiché à côté de l'objet dans la boîte de réception. */
  preview: string;
  title: string;
  greeting: string;
  paragraphs: string[];
  details?: { label: string; value: string }[];
  steps?: string[];
  button?: { label: string; url: string };
  /** Précision affichée sous le bouton. */
  note?: string;
}

const INK = '#2b1115';
const MUTED = '#6d5a55';
const BRAND = '#6a0d1a';
const LINE = '#f0e3cf';
const SIGN_OFF = 'L’équipe CloseIA';
const AUTOMATIC =
  'Message envoyé automatiquement par CloseIA. Si vous ne l’attendiez pas, prévenez l’administrateur de votre établissement.';

export const escapeHtml = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        character
      ] ?? character,
  );

/** Version texte : même contenu, pour les messageries sans HTML (et moins de risques de spam). */
export function renderText(content: EmailContent): string {
  const { details = [], steps = [], button, note } = content;
  return [
    `${content.greeting},`,
    ...content.paragraphs,
    details.map(({ label, value }) => `${label} : ${value}`).join('\n'),
    steps.map((step, index) => `${index + 1}. ${step}`).join('\n'),
    button ? `${button.label} :\n${button.url}` : '',
    note ?? '',
    SIGN_OFF,
    `--\n${AUTOMATIC}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** Tableaux et styles en ligne : seule mise en page fiable dans Gmail, Outlook et sur téléphone. */
export function renderHtml(content: EmailContent, siteUrl: string): string {
  const { details = [], steps = [], button, note } = content;
  const text = (value: string, style = '') =>
    `<p style="margin:0 0 14px;color:${MUTED};font-size:15px;line-height:1.65;${style}">${escapeHtml(value)}</p>`;
  const logo = escapeHtml(new URL('/logo.png', siteUrl).toString());

  const detailRows = details
    .map(
      ({ label, value }, index) =>
        `<tr><td style="padding:11px 16px;${index ? `border-top:1px solid ${LINE};` : ''}color:${MUTED};font-size:13px;width:38%">${escapeHtml(label)}</td><td style="padding:11px 16px;${index ? `border-top:1px solid ${LINE};` : ''}color:${INK};font-size:14px;font-weight:700;word-break:break-word">${escapeHtml(value)}</td></tr>`,
    )
    .join('');
  const stepRows = steps
    .map(
      (step, index) =>
        `<tr><td valign="top" style="padding:0 12px 12px 0;width:28px"><div style="width:26px;height:26px;border-radius:13px;background:#fde7cf;color:${BRAND};font-size:13px;font-weight:700;line-height:26px;text-align:center">${index + 1}</div></td><td style="padding:2px 0 12px;color:${INK};font-size:15px;line-height:1.55">${escapeHtml(step)}</td></tr>`,
    )
    .join('');
  const url = button ? escapeHtml(button.url) : '';

  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(content.title)}</title>
</head>
<body style="margin:0;padding:0;background:#fdf6ea;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(content.preview)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fdf6ea"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#ffffff;border:1px solid ${LINE};border-top:5px solid #f77f00;border-radius:14px">
<tr><td style="padding:22px 30px 0"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="padding-right:10px"><img src="${logo}" width="60" height="40" alt="" style="display:block;border:0"></td><td style="color:${BRAND};font-size:20px;font-weight:700">Close<span style="color:#d96b00">IA</span></td></tr></table></td></tr>
<tr><td style="padding:22px 30px 26px">
<h1 style="margin:0 0 18px;color:${INK};font-size:23px;line-height:1.3">${escapeHtml(content.title)}</h1>
${text(`${content.greeting},`, `color:${INK};font-weight:700`)}
${content.paragraphs.map((paragraph) => text(paragraph)).join('\n')}
${detailRows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px;background:#fffaf2;border:1px solid ${LINE};border-radius:10px">${detailRows}</table>` : ''}
${stepRows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 8px">${stepRows}</table>` : ''}
${
  button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 16px"><tr><td style="background:${BRAND};border-radius:10px"><a href="${url}" style="display:inline-block;padding:14px 26px;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${escapeHtml(button.label)}</a></td></tr></table>
<p style="margin:0 0 14px;color:${MUTED};font-size:12px;line-height:1.6">Le bouton ne marche pas ? Copiez cette adresse dans votre navigateur :<br><a href="${url}" style="color:${BRAND};word-break:break-all">${url}</a></p>`
    : ''
}
${note ? text(note, 'font-size:13px') : ''}
<p style="margin:18px 0 0;color:${INK};font-size:15px">${SIGN_OFF}</p>
</td></tr>
<tr><td style="border-top:1px solid ${LINE};padding:16px 30px 20px;color:#8a766f;font-size:12px;line-height:1.6">${AUTOMATIC}</td></tr>
</table>
</td></tr></table>
</body>
</html>`;
}
