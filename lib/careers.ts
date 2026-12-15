/** Jobs on the career page. Change the words here. Set open to false to hide a job. */
export const CAREERS = [
  {
    id: 'pharmacy-assistant',
    title: 'Pharmacy Assistant',
    short: 'Help customers at our counter in Dadhikot',
    tasks: ['Welcome customers and find the right product', 'Keep shelves, stock and expiry dates in order', 'Pack website orders and work with our pharmacist'],
    extra: { label: 'Training or council registration (if you have it)', placeholder: 'For example, Diploma in Pharmacy' },
    open: true,
  },
  {
    id: 'social-media-expert',
    title: 'Social Media Expert',
    short: 'Grow MedGlow on TikTok, Instagram and Facebook',
    tasks: ['Plan posts for the week and publish them', 'Answer comments and messages kindly', 'See what people like and suggest new ideas'],
    extra: { label: 'Link to a page you manage', placeholder: 'TikTok, Instagram or Facebook link' },
    open: true,
  },
  {
    id: 'content-creator',
    title: 'Content Creator',
    short: 'Make videos and photos people want to watch',
    tasks: ['Film and edit short skin care and baby care videos', 'Take clear product photos', 'Write simple captions in Nepali and English'],
    extra: { label: 'Link to your videos or photos', placeholder: 'TikTok, Instagram or Google Drive link' },
    open: true,
  },
].filter((job) => job.open)
export type Career = (typeof CAREERS)[number]
