export interface CareerStop {
  id: string;
  order: number;
  yearTag: string;
  company: string;
  shortName: string;
  role: string;
  period: string;
  location: string;
  logo?: string;
  logoDarkBg?: boolean;
  accentHex: string;
  pos: { x: number; z: number };
  triggerRadius: number;
  spawnOffset: { x: number; z: number; yaw: number };
  current?: boolean;
  summary: string;
  highlights: string[];
  tech: string[];
  externalLink?: { label: string; url: string };
}

export interface SocialSign {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  isInternalRoute?: boolean;
  pos: { x: number; z: number };
  colorHex: string;
}

export interface SkillShowcaseItem {
  id: string;
  label: string;
  years: string;
  logoPath: string;
  colorHex: string;
}

export interface CarHandlingConfig {
  topSpeed: number;
  boostSpeed: number;
  acceleration: number;
  turnSpeed: number;
  /** 0 = tight rail grip, 100 = effortless drift/powerslide */
  driftFactor: number;
}

export interface CarPreset {
  id: string;
  name: string;
  subtitle: string;
  badge: string;
  modelUrl: string;
  targetLength: number;
  accentHex: string;
  handling: CarHandlingConfig;
}

export const CAR_PRESETS: CarPreset[] = [
  {
    id: 'audi-a4',
    name: 'Audi A4 (Daily Driver)',
    subtitle: 'Personal AWD Sport Sedan',
    badge: 'Default Ride',
    modelUrl: 'models/Authors_Car.glb',
    targetLength: 4.5,
    accentHex: '#38bdf8',
    handling: {
      topSpeed: 33,
      boostSpeed: 50,
      acceleration: 29,
      turnSpeed: 2.6,
      driftFactor: 42
    }
  },
  {
    id: 'porsche',
    name: 'Porsche 911 Turbo (1975)',
    subtitle: 'Air-Cooled 930 Widowmaker',
    badge: 'Balanced Classic',
    modelUrl: 'models/porsche_911_930_turbo_1975.glb',
    targetLength: 4.2,
    accentHex: '#38bdf8',
    handling: {
      topSpeed: 31,
      boostSpeed: 47,
      acceleration: 26,
      turnSpeed: 2.45,
      driftFactor: 48
    }
  },
  {
    id: '350z',
    name: "Rachel's 350Z (NFSU2)",
    subtitle: 'Widebody Underground Drift Spec',
    badge: 'Easy Drift',
    modelUrl: 'models/rachels_350z_nfs_u2.glb',
    targetLength: 4.25,
    accentHex: '#22c55e',
    handling: {
      topSpeed: 30,
      boostSpeed: 46,
      acceleration: 28,
      turnSpeed: 2.95,
      driftFactor: 86
    }
  },
  {
    id: 'gtr',
    name: 'Liberty Walk GT-R R35',
    subtitle: '2022 Liberty Walk Twin-Turbo',
    badge: 'Street Missile',
    modelUrl: 'models/2022_lb-silhouette_works_gt_nissan_35gt-rr_r35.glb',
    targetLength: 4.55,
    accentHex: '#f59e0b',
    handling: {
      topSpeed: 36,
      boostSpeed: 54,
      acceleration: 34,
      turnSpeed: 2.65,
      driftFactor: 64
    }
  },
  {
    id: 'rb22',
    name: 'RB22 Formula 1 Car',
    subtitle: '2026 Formula 1 Race Car',
    badge: 'F1 Downforce',
    modelUrl: 'models/2026_redbull_rb22.glb',
    targetLength: 5.0,
    accentHex: '#ef4444',
    handling: {
      topSpeed: 42,
      boostSpeed: 62,
      acceleration: 40,
      turnSpeed: 3.15,
      driftFactor: 16
    }
  }
];

export const WORLD_HALF_SIZE = 160;
export const WORLD_ARENA_LIMIT = 154;

export const SKILLS_PARK_POS = { x: -58, z: 32 };

export const CAREER_STOPS: CareerStop[] = [
  {
    id: 'ulster',
    order: 1,
    yearTag: '2016–2020',
    company: 'Ulster University',
    shortName: 'Ulster Uni',
    role: 'BEng (Hons) Computer Games Development',
    period: 'September 2016 – May 2020',
    location: 'Derry / Londonderry • 2:1 Honours',
    accentHex: '#a855f7',
    pos: { x: -84, z: 68 },
    triggerRadius: 11.5,
    spawnOffset: { x: -72, z: 56, yaw: -Math.PI * 0.75 },
    summary:
      'Graduated with Second Class Honours, Upper Division (2:1). Built a strong foundation in C#, Java, interactive 3D systems, and collaborative software leadership.',
    highlights: [
      'Led and collaborated across multiple group software & game engineering projects.',
      'Engineered networked socket endpoints to integrate and utilise voice AI in interactive applications.',
      'Completed extensive object-oriented programming coursework in C# and Java.'
    ],
    tech: ['C#', 'Java', 'Networked Sockets', 'Voice AI', '3D Math', 'Team Leadership']
  },
  {
    id: 'rocketflair',
    order: 2,
    yearTag: '2020–2022',
    company: 'RocketFlair Studios',
    shortName: 'RocketFlair',
    role: 'Gameplay Developer',
    period: 'May 2020 – March 2022',
    location: 'Belfast, UK',
    logo: 'images/Rocket-Flair-Studios.png',
    logoDarkBg: true,
    accentHex: '#06b6d4',
    pos: { x: -108, z: -28 },
    triggerRadius: 11.5,
    spawnOffset: { x: -92, z: -28, yaw: Math.PI * 0.5 },
    summary:
      'Built core gameplay, navigation, and AI systems for commercial PC strategy titles from vertical slice through beta release preparation.',
    highlights: [
      'Developed core C# & Unity 3D gameplay systems for Paradox Interactive title Surviving the Abyss (Steam) and contributed to Dynasty of the Sands.',
      'Architected navigation, quest, and Point of Interest (POI) systems from scratch.',
      'Refactored performance-critical systems causing long-session frame-rate degradation to hit target FPS.',
      'Maintained automated Unity CI build pipelines in Jenkins alongside Git & GitHub workflows.'
    ],
    tech: ['C#', 'Unity 3D', 'Navigation & POI', 'Performance Profiling', 'Git & GitHub', 'Jenkins CI'],
    externalLink: {
      label: 'Watch Surviving the Abyss Trailer',
      url: 'https://www.youtube.com/watch?v=njF-9qjGw_4'
    }
  },
  {
    id: 'civica',
    order: 3,
    yearTag: '2022–2023',
    company: 'Civica UK',
    shortName: 'Civica UK',
    role: 'Software Engineer',
    period: 'March 2022 – May 2023',
    location: 'Belfast, UK',
    logo: 'images/Civica.png',
    accentHex: '#10b981',
    pos: { x: -56, z: -100 },
    triggerRadius: 11.5,
    spawnOffset: { x: -56, z: -84, yaw: 0 },
    summary:
      'Delivered full-stack C#, .NET MVC, and Microsoft Azure cloud services supporting local government contracts across Northern Ireland, including AccessNI.',
    highlights: [
      'Full-stack C# engineering with .NET MVC, Razor views, and Microsoft Azure for public-sector web platforms.',
      'Built a custom C# CLI tool interacting with Azure to automate tenant app registrations and client secret provisioning.',
      'Engineered a secure C# REST API for document storage and retrieval backed by Azure Blob Storage and Cosmos DB.',
      'Managed sprint boards, repositories, and CI/CD pipelines across delivery teams using Azure DevOps.'
    ],
    tech: ['C#', '.NET MVC & Razor', 'Azure Blob Storage', 'Cosmos DB', 'Azure CLI Tooling', 'Azure DevOps']
  },
  {
    id: 'marmalade',
    order: 4,
    yearTag: '2023–2024',
    company: 'Marmalade Game Studio',
    shortName: 'Marmalade',
    role: 'Backend Engineer',
    period: 'June 2023 – July 2024',
    location: 'London, UK',
    logo: 'images/Marmalade-Game-Studio.png',
    accentHex: '#f59e0b',
    pos: { x: 56, z: -100 },
    triggerRadius: 11.5,
    spawnOffset: { x: 56, z: -84, yaw: 0 },
    summary:
      'Engineered high-concurrency C# cloud backends powering multi-platform commercial games including Monopoly and Ticket to Ride, plus a cross-game social app.',
    highlights: [
      'Developed C# Azure Function Apps serving high-concurrency PC, mobile, and console game clients.',
      'Integrated Kids Web Services (KWS) parental consent and multi-provider login verification workflows.',
      'Built and maintained reusable Unity UPM packages in C# for rapid cross-studio backend integration.',
      'Managed millions of player accounts, social profiles, and game documents in Azure Cosmos DB & SQL using Perforce (P4V).'
    ],
    tech: ['C#', 'Azure Function Apps', 'Azure Cosmos DB', 'Unity UPM Packages', 'Kids Web Services', 'Perforce P4V']
  },
  {
    id: 'eso',
    order: 5,
    yearTag: '2024–2025',
    company: 'ESO',
    shortName: 'ESO',
    role: 'Software Development Engineer',
    period: 'July 2024 – April 2025',
    location: 'Belfast, UK',
    logo: 'images/ESO.png',
    accentHex: '#3b82f6',
    pos: { x: 108, z: -20 },
    triggerRadius: 11.5,
    spawnOffset: { x: 92, z: -20, yaw: -Math.PI * 0.5 },
    summary:
      'Full-stack software engineering on core internal and customer-supporting healthcare and emergency response platforms across the US.',
    highlights: [
      'Full-stack development with Angular (Angular 14 & legacy AngularJS), TypeScript, .NET, and SQL Server.',
      'Maintained and expanded shared internal applications relied upon by all company product lines.',
      'Built serverless .NET Azure Functions backed by SQL Server databases and optimised stored procedures.',
      'Managed Azure DevOps release pipelines and multi-environment deployments.'
    ],
    tech: ['Angular 14 & AngularJS', 'TypeScript', 'C# & .NET', 'Azure Functions', 'SQL Server', 'Azure DevOps']
  },
  {
    id: 'redbull',
    order: 6,
    yearTag: '2025+',
    company: 'Oracle Red Bull Racing',
    shortName: 'Red Bull Racing',
    role: 'Software Engineer',
    period: 'April 2025 – Present',
    location: 'Milton Keynes, UK',
    logo: 'images/Red-Bull-Racing.png',
    accentHex: '#ef4444',
    pos: { x: 80, z: 72 },
    triggerRadius: 12.0,
    spawnOffset: { x: 68, z: 58, yaw: Math.PI * 0.75 },
    current: true,
    summary:
      'Full-stack engineering using Angular, TypeScript, .NET, and SQL Server—designing mission-critical internal platforms supporting Formula 1 operations.',
    highlights: [
      'Full system design, architecture, and development of a new .NET MVC application modernising HR workflows across the business.',
      'Maintaining and improving custom timesheet and budget planning software supporting FIA Cost Cap compliance.',
      'Engineered integrations with Oracle HR supplying reliable data across internal apps and automated processes.',
      'Optimising multi-million-row SQL Server tables and stored procedures, plus Power BI dashboards and Azure DevOps CI/CD.'
    ],
    tech: ['C# & .NET MVC', 'Angular & TypeScript', 'SQL Server', 'Oracle HR Integration', 'Power BI', 'FIA Cost Cap Tools']
  }
];

export const SKILLS_SHOWCASE: SkillShowcaseItem[] = [
  { id: 'csharp', label: 'C#', years: '6 YRS', logoPath: 'images/skills/csharp.svg', colorHex: '#c084fc' },
  { id: 'dotnet', label: '.NET', years: '5+ YRS', logoPath: 'images/skills/dotnet.svg', colorHex: '#818cf8' },
  { id: 'angular', label: 'Angular', years: '2 YRS', logoPath: 'images/skills/angular.svg', colorHex: '#f43f5e' },
  { id: 'typescript', label: 'TypeScript', years: '2 YRS', logoPath: 'images/skills/typescript.svg', colorHex: '#38bdf8' },
  { id: 'sql', label: 'SQL Server', years: '2+ YRS', logoPath: 'images/skills/sql.svg', colorHex: '#f59e0b' },
  { id: 'azure', label: 'Azure', years: '2+ YRS', logoPath: 'images/skills/azure.svg', colorHex: '#0ea5e9' },
  { id: 'cosmos', label: 'Cosmos DB', years: '2+ YRS', logoPath: 'images/skills/cosmos.svg', colorHex: '#2dd4bf' },
  { id: 'powerbi', label: 'Power BI', years: '1+ YR', logoPath: 'images/skills/powerbi.svg', colorHex: '#facc15' },
  { id: 'unity', label: 'Unity 3D', years: '3 YRS', logoPath: 'images/skills/unity.svg', colorHex: '#e2e8f0' },
  { id: 'git', label: 'Git / DevOps', years: '3+ YRS', logoPath: 'images/skills/git.svg', colorHex: '#fb923c' }
];

export const SOCIAL_SIGNS: SocialSign[] = [
  {
    id: 'linkedin',
    label: 'LinkedIn',
    subtitle: 'Connect with Barry',
    url: 'https://www.linkedin.com/in/barry-hargan-556b5b134/',
    pos: { x: 38, z: 24 },
    colorHex: '#0ea5e9'
  },
  {
    id: 'github',
    label: 'GitHub',
    subtitle: 'github.com/Barry007H',
    url: 'https://github.com/Barry007H',
    pos: { x: 52, z: 24 },
    colorHex: '#cbd5e1'
  },
  {
    id: 'email',
    label: 'Email Barry',
    subtitle: 'barry7892013@gmail.com',
    url: 'mailto:barry7892013@gmail.com',
    pos: { x: 38, z: 38 },
    colorHex: '#38bdf8'
  },
  {
    id: 'cv',
    label: 'Full Written CV',
    subtitle: 'Open Experience Page',
    url: '/about',
    isInternalRoute: true,
    pos: { x: 52, z: 38 },
    colorHex: '#22c55e'
  }
];
