// Semua data portfolio di satu tempat. Teks yang tampil di dunia/UI berbahasa Inggris.
// Path gambar/file relatif terhadap folder public/ (huruf besar-kecil harus sama persis dengan nama file).

// Video demo produk (dibundel Vite dari app/assets)
import arcanaVideo from '../app/assets/images/Product/arcana/demo-trailer.mp4';
import atelierVideo from '../app/assets/images/Product/atelier/atelier-demo-trailer.mp4';
import azuraVideo from '../app/assets/images/Product/azura/demo-trailer.mp4';
import estatexVideo from '../app/assets/images/Product/estatex/demo-trailer.mp4';
import forgeVideo from '../app/assets/images/Product/forge/forge-demo-1920x1080-60fps.mp4';
import lumoraVideo from '../app/assets/images/Product/lumora/lumora-trailer.mp4';
import neuralVideo from '../app/assets/images/Product/neural/projectly-trailer.mp4';
import nexoraVideo from '../app/assets/images/Product/nexora/nexora-trailer.mp4';
import noireVideo from '../app/assets/images/Product/noire/noire-trailer.mp4';
import syntraVideo from '../app/assets/images/Product/syntra/demo-trailer.mp4';
import vantaVideo from '../app/assets/images/Product/vanta/01-product-trailer.mp4';
import veloraVideo from '../app/assets/images/Product/velora/demo-trailer.mp4';
import peopleosVideo from '../app/assets/images/Product/peopleos/peopleos-demo.mp4';
import inspectlyVideo from '../app/assets/images/Product/inspectly/inspectly-demo.mp4';
import taskoraVideo from '../app/assets/images/Product/taskora/taskora-preview-60fps.mp4';
import kivraVideo from '../app/assets/images/Product/kivra/kivra-preview-60fps.mp4';

export const PROFILE = {
  name: 'Teguh Rinaldi',
  firstName: 'Teguh',
  lastName: 'Rinaldi',
  brand: 'TR',
  year: "'26"
};

// ---------- Opening ----------
export const OPENING = {
  greet: [
    [{ text: 'Hi! 👋 Welcome to my portfolio.' }],
    [{ text: "I'm " }, { text: 'Teguh Rinaldi', bold: true }, { text: '.' }]
  ]
};

// ---------- Navigasi: tombol di bubble "Where to next?" ----------
// id = section tujuan. 'world' = ANOTHER WORLD (fase berikutnya; sekarang hanya "Coming soon!").
export const NAV = [
  { id: 'about', label: 'ABOUT' },
  { id: 'projects', label: 'PROJECTS' },
  { id: 'products', label: 'PRODUCTS' },
  { id: 'contact', label: 'CONTACT' },
  { id: 'world', label: '✦ ANOTHER WORLD' }
];

// ---------- About ----------
export const ABOUT = {
  photo: '/images/poto_teguh.jpeg',   // ditampilkan hitam-putih di billboard
  label: '( 01 ) — ABOUT ME',
  headline: "Hey, I'm Teguh — a frontend engineer who loves turning UI/UX into clean, scalable interfaces.",
  muted: 'From blank projects to production-ready products.',
  paragraph:
    "I'm Teguh Rinaldi, a frontend engineer focused on turning UI/UX designs and business requirements into real, usable products. I enjoy figuring out how a design should translate into components, layouts, and a frontend architecture that can actually grow with the product. I've built enterprise applications from scratch using React, Next.js, and TypeScript, while working with APIs, state management, authentication, and complex data-driven interfaces.",
  pillars: [
    { num: '01', title: 'UI', body: 'I enjoy turning Figma designs into responsive interfaces where layout, spacing, and positioning actually feel right.' },
    { num: '02', title: 'Architecture', body: 'I think about the structure behind the interface — reusable components, state, API integration, and a codebase that can grow with the product.' },
    { num: '03', title: 'Ownership', body: 'From an empty repository to deployment, I enjoy taking ownership and figuring out how things should work along the way.' }
  ],
  skills: ['Frontend Architecture', 'UI Implementation', 'Responsive Design', 'React', 'Next.js', 'TypeScript', 'Tailwind CSS', 'Shadcn UI', 'REST API Integration', 'TanStack Query'],
  caption: "TEGUH RINALDI / '26"
};

// ---------- Projects (papan di panggung putar) ----------
// status: 'IN PROGRESS' | 'SHIPPED'. color = warna papan sebelum thumbnail selesai dimuat.
export const PROJECTS = [
  { name: 'PeopleOS', team: 'Workforce & HR Management', year: '2026', type: 'FLUTTER · LARAVEL', status: 'SHIPPED', thumbnail: '/images/peopleos/hero.png', link: 'https://github.com/teguhrinaldi/peopleOS', color: '#223c36' },
  { name: 'Taskora', team: 'AI Workflow Automation', year: '2026', type: 'NEXT.JS · AI', status: 'SHIPPED', thumbnail: '/images/taskora/workspace.png', link: 'https://taskora-ai-workflow-automation.vercel.app/', color: '#474dd9' },
  { name: 'Inspectly', team: 'Inspection & Field Reporting', year: '2026', type: 'FLUTTER · LARAVEL', status: 'SHIPPED', thumbnail: '/images/inspectly/hero.png', link: 'https://github.com/teguhrinaldi/Inspectly', color: '#20374a' },
  { name: 'Kivra', team: 'AI Knowledge Assistant', year: '2026', type: 'NEXT.JS · RAG', status: 'SHIPPED', thumbnail: '/images/kivra/workspace.png', link: 'https://kivra-ai-knowledge-assistant.vercel.app/', color: '#474dd9' },
  { name: 'E-OS (Outsource Monitoring)', team: 'KAI Group Team', year: '2025', type: 'WEB APP', status: 'IN PROGRESS', thumbnail: '/images/E-OS/E-OS.jpeg', link: null, color: '#2F2A6E' },
  { name: 'ITMS', team: 'Internal Team', year: '2025', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/Itms/Itms.jpeg', link: null, color: '#1D1917' },
  { name: 'Portal Internhub', team: 'Internship Portal', year: '2025', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/internhub-portal/Internhub.png', link: null, color: '#7A3A1A' },
  { name: 'Internhub CMS', team: 'Internship CMS', year: '2025', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/Internhub-cms/cms.png', link: null, color: '#5E4130' },
  { name: 'PPID', team: 'Information Management', year: '2025', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/PPID/ppid.png', link: null, color: '#2B2725' },
  { name: 'Gamification Live Tracking', team: 'Live Tracking', year: '2024', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/gamifikasi/gamifikasi.png', link: null, color: '#4D2A18' },
  { name: 'Nelcish Gigbag', team: 'E-commerce', year: '2023', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/nelcish2.jpg', link: null, color: '#94603A' },
  { name: 'Dwidaya Tour & Travel', team: 'Travel Booking', year: '2023', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/dwidaya.png', link: null, color: '#3A3533' },
  { name: 'Visit Indonesia', team: 'Travel Booking', year: '2023', type: 'WEB APP', status: 'SHIPPED', thumbnail: '/images/visit.png', link: null, color: '#B4521F' }
];
export const PROJECTS_LABEL = '( 02 ) — SELECTED WORK';

// Papan angka split-flap: [angka (satu digit, ditampilkan dengan "+"), label]
export const STATS = [['3', 'YEARS OF FRONTEND ENGINEER'], ['3', 'COMPANY WORK WITH'], ['8', 'PROJECTS WORKED ON']];

// ---------- Products (dinding TV) ----------
// thumbnail: null = layar menampilkan nama produk. video diputar hanya saat TV aktif.
export const PRODUCTS = [
  { name: 'PeopleOS', title: 'PeopleOS — Workforce & HR Management System', thumbnail: '/images/peopleos/hero.png', video: peopleosVideo, link: 'https://github.com/teguhrinaldi/peopleOS', demoLabel: 'SOURCE CODE' },
  { name: 'Taskora', title: 'Taskora — AI Workflow Automation', thumbnail: '/images/taskora/workspace.png', video: taskoraVideo, link: 'https://taskora-ai-workflow-automation.vercel.app/' },
  { name: 'Inspectly', title: 'Inspectly — Inspection & Field Reporting System', thumbnail: '/images/inspectly/hero.png', video: inspectlyVideo, link: 'https://github.com/teguhrinaldi/Inspectly', demoLabel: 'SOURCE CODE' },
  { name: 'Kivra', title: 'Kivra — AI Knowledge Assistant', thumbnail: '/images/kivra/workspace.png', video: kivraVideo, link: 'https://kivra-ai-knowledge-assistant.vercel.app/' },
  { name: 'ARCANA', title: 'ARCANA — Architecture Studio Website Template Nextjs', thumbnail: null, video: arcanaVideo, link: 'https://arcana-architecture.netlify.app/' },
  { name: 'ATELIER', title: 'ATELIER — Editorial Fashion House Template Nextjs', thumbnail: null, video: atelierVideo, link: 'https://atelier-fashionhouse.netlify.app/' },
  { name: 'AZURA', title: 'AZURA — Cinematic Resort & Hotel Website Template Nextjs', thumbnail: null, video: azuraVideo, link: 'https://azura-hotel.netlify.app/' },
  { name: 'ESTATEX', title: 'ESTATEX — Editorial Luxury Real Estate Template', thumbnail: null, video: estatexVideo, link: 'https://estatex-realestate.netlify.app/' },
  { name: 'FORGE', title: 'FORGE — Performance Training Studio Template Nextjs', thumbnail: null, video: forgeVideo, link: 'https://forge-muscle.netlify.app/' },
  { name: 'LUMORA', title: 'LUMORA — Interactive Grooming Studio Template', thumbnail: null, video: lumoraVideo, link: 'https://lumora-grooming.netlify.app/' },
  { name: 'NEURAL', title: 'NEURAL — SaaS Project & Team Operations Frontend', thumbnail: null, video: neuralVideo, link: 'https://neural-dashboardproject.netlify.app/dashboard' },
  { name: 'NEXORA', title: 'NEXORA — AI SaaS Dashboard Template', thumbnail: null, video: nexoraVideo, link: 'https://nexora-dashboardsaas.netlify.app/' },
  { name: 'NOIRÉ', title: 'NOIRÉ — Editorial Fine-Dining Restaurant Template', thumbnail: null, video: noireVideo, link: 'https://noire-dining.netlify.app/' },
  { name: 'SYNTRA', title: 'SYNTRA — Connected-Learning Education Website Template', thumbnail: null, video: syntraVideo, link: 'https://syntra-course.netlify.app/' },
  { name: 'VANTA', title: 'VANTA — Cinematic 3D Automotive Website Template', thumbnail: null, video: vantaVideo, link: 'https://vanta-automotive.netlify.app/' },
  { name: 'VELORA', title: 'VELORA — Creative Agency & Portfolio Template', thumbnail: null, video: veloraVideo, link: 'https://velora-studioscreative.netlify.app/' }
];
export const PRODUCTS_LABEL = '( 03 ) — INDEPENDENT PRODUCTS';

// ---------- Contact ----------
export const CONTACT = {
  label: '( 04 ) — GET IN TOUCH',
  email: 'teguhrinaldi23@gmail.com',
  socials: [
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/teguh-rinaldi-a1a58717b/' },
    { label: 'Instagram', url: 'https://www.instagram.com/teguhrinaldi/' },
    { label: 'GitHub', url: 'https://github.com/teguhrinaldi' },
    { label: 'oddlyrinaldi', url: 'https://oddlyrinaldi.pages.dev/' }
  ],
  resume: '/CV_TeguhRinaldi.pdf',
  resumeName: 'resume.pdf',
  footer: '© 2026 TEGUH RINALDI — TR'
};

// ---------- Teks bubble karakter ----------
export const LINES = {
  whereShould: 'Where should we go?',
  whereNext: 'Where to next?',
  about: "Let's get to know each other!",
  projects: "Here's what I've been building.",
  cooking: 'Still cooking!',
  shipped: 'Shipped and live!',
  whoa: 'Whoa, easy!',
  channel: 'Pick a channel!',
  oldTv: 'Old TVs, right?',
  seeYou: 'See you over there!',
  welcomeBack: 'Welcome back!',
  wrap: "That's a wrap!",
  together: "Let's build something together.",
  fullStory: 'Want the full story?',
  flying: 'Your message is flying over!',
  thanks: 'Thanks for stopping by!',
  soon: 'Coming soon!'
};
