import { Category, Course } from '../types/hub';

export const CATEGORIES: Category[] = [
  {
    id: 'digital-marketing',
    name: { en: 'Digital Marketing', ml: 'ഡിജിറ്റൽ മാർക്കറ്റിംഗ്' },
    description: {
      en: 'Search visibility, social growth, online ads, and content strategy.',
      ml: 'സെർച്ച് റാങ്കിംഗ്, സോഷ്യൽ മീഡിയ വളർച്ച, ഓൺലൈൻ പരസ്യങ്ങൾ, കണ്ടന്റ് തന്ത്രങ്ങൾ.',
    },
    iconName: 'Megaphone',
  },
  {
    id: 'multimedia',
    name: { en: 'Multimedia', ml: 'മൾട്ടിമീഡിയ' },
    description: {
      en: 'Visual design, digital editing, motion graphics, and photography tools.',
      ml: 'ഗ്രാഫിക് ഡിസൈൻ, വീഡിയോ എഡിറ്റിംഗ്, ആനിമേഷൻ, ഡിജിറ്റൽ ഫോട്ടോഗ്രാഫി.',
    },
    iconName: 'Film',
  },
  {
    id: 'creative',
    name: { en: 'Creative', ml: 'ക്രിയേറ്റീവ്' },
    description: {
      en: 'Product interfaces, AI video workflows, and YouTube storytelling.',
      ml: 'UI/UX ഡിസൈൻ, AI വീഡിയോ നിർമ്മാണം, യൂട്യൂബ് കണ്ടന്റ് ക്രിയേഷൻ.',
    },
    iconName: 'Sparkles',
  },
  {
    id: 'accounting-office',
    name: { en: 'Accounting & Office', ml: 'അക്കൗണ്ടിംഗും ഓഫീസും' },
    description: {
      en: 'Bookkeeping essentials, spreadsheets, dashboards, documents, and slides.',
      ml: 'അടിസ്ഥാന അക്കൗണ്ടിംഗ്, എക്സൽ, പവർ ബിഐ, വേഡ്, പവർപോയിന്റ്.',
    },
    iconName: 'Calculator',
  },
  {
    id: 'technology',
    name: { en: 'Technology', ml: 'ടെക്നോളജി' },
    description: {
      en: 'Core computing, typing, AI tools, web, coding, security, and analytics.',
      ml: 'കമ്പ്യൂട്ടർ അടിസ്ഥാനം, ടൈപ്പിംഗ്, AI ടൂളുകൾ, വെബ്, കോഡിംഗ്, സൈബർ സുരക്ഷ.',
    },
    iconName: 'Cpu',
  },
  {
    id: 'english',
    name: { en: 'English', ml: 'ഇംഗ്ലീഷ്' },
    description: {
      en: 'Structured English grammar, reading, writing, and daily spoken fluency.',
      ml: 'ഇംഗ്ലീഷ് വ്യാകരണം, വായന, എഴുത്ത്, ദൈനംദിന സംസാര പരിശീലനം.',
    },
    iconName: 'BookOpenCheck',
  },
  {
    id: 'indian-languages',
    name: { en: 'Indian Languages', ml: 'ഇന്ത്യൻ ഭാഷകൾ' },
    description: {
      en: 'Learn scripts, pronunciation, and daily conversations in 10 Indian languages.',
      ml: '10 ഇന്ത്യൻ ഭാഷകളിലെ അക്ഷരങ്ങൾ, ഉച്ചാരണം, സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    iconName: 'Languages',
  },
  {
    id: 'foreign-languages',
    name: { en: 'Foreign Languages', ml: 'വിദേശ ഭാഷകൾ' },
    description: {
      en: 'Global languages from alphabets and tones to real-world communication.',
      ml: 'അക്ഷരമാല മുതൽ നിത്യജീവിത സംഭാഷണം വരെ വിദേശ ഭാഷകൾ പഠിക്കാം.',
    },
    iconName: 'Globe2',
  },
  {
    id: 'business',
    name: { en: 'Business', ml: 'ബിസിനസ്' },
    description: {
      en: 'Freelancing, entrepreneurship, e-commerce, sales, support, and projects.',
      ml: 'ഫ്രീലാൻസിംഗ്, ബിസിനസ് തുടക്കം, ഇ-കൊമേഴ്സ്, സെയിൽസ്, പ്രോജക്ട് മാനേജ്മെന്റ്.',
    },
    iconName: 'Briefcase',
  },
  {
    id: 'life-skills',
    name: { en: 'Life Skills', ml: 'ലൈഫ് സ്കിൽസ്' },
    description: {
      en: 'Interviews, confidence, speaking, time management, and personal finance.',
      ml: 'ഇന്റർവ്യൂ മികവ്, വ്യക്തിത്വ വികസനം, പ്രസംഗം, സമയ-ധന നിയന്ത്രണം.',
    },
    iconName: 'Compass',
  },
];

export const COURSES: Course[] = [
  // 1. Digital Marketing
  {
    id: 'seo',
    categoryId: 'digital-marketing',
    title: { en: 'SEO (Search Engine Optimization)', ml: 'SEO (സെർച്ച് എഞ്ചിൻ ഒപ്റ്റിമൈസേഷൻ)' },
    shortDescription: {
      en: 'Rank websites higher on search engines using keyword research and on-page structure.',
      ml: 'കീവേഡ് ഗവേഷണത്തിലൂടെയും മികച്ച ഉള്ളടക്കത്തിലൂടെയും വെബ്സൈറ്റുകൾ സെർച്ചിൽ മുന്നിലെത്തിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'How search engines crawl and index pages',
        'Finding high-intent keywords with free digital tools',
        'Writing clear titles, headings, and meta descriptions',
        'Measuring organic traffic and fixing technical issues',
      ],
      ml: [
        'സെർച്ച് എഞ്ചിനുകൾ വെബ് പേജുകൾ എങ്ങനെ വായിക്കുന്നു',
        'സൗജന്യ ടൂളുകൾ വഴി ശരിയായ കീവേഡുകൾ കണ്ടെത്തൽ',
        'മികച്ച തലക്കെട്ടുകളും മെറ്റാ വിവരണങ്ങളും എഴുതൽ',
        'സെർച്ച് ട്രാഫിക് അളക്കലും തിരുത്തലുകളും',
      ],
    },
    estimatedHours: 8,
    isPracticalSoftware: true,
    popular: true,
  },
  {
    id: 'social-media-marketing',
    categoryId: 'digital-marketing',
    title: { en: 'Social Media Marketing', ml: 'സോഷ്യൽ മീഡിയ മാർക്കറ്റിംഗ്' },
    shortDescription: {
      en: 'Build engaged audiences and plan content calendars across digital platforms.',
      ml: 'വിവിധ ഡിജിറ്റൽ പ്ലാറ്റ്‌ഫോമുകളിൽ മികച്ച കണ്ടന്റിലൂടെ പ്രേക്ഷകരെ വളർത്താം.',
    },
    whatYouWillLearn: {
      en: [
        'Choosing the right platform for an audience',
        'Planning weekly content calendars and hooks',
        'Reading reach, engagement, and retention metrics',
        'Building a consistent brand voice',
      ],
      ml: [
        'ശരിയായ പ്ലാറ്റ്‌ഫോം തിരഞ്ഞെടുക്കൽ',
        'പ്രതിവാര കണ്ടന്റ് കലണ്ടർ തയ്യാറാക്കൽ',
        'റീച്ചും എൻഗേജ്‌മെന്റും വിലയിരുത്തൽ',
        'ബ്രാൻഡ് ഐഡന്റിറ്റി രൂപപ്പെടുത്തൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },
  {
    id: 'online-advertising',
    categoryId: 'digital-marketing',
    title: { en: 'Online Advertising', ml: 'ഓൺലൈൻ പരസ്യങ്ങൾ' },
    shortDescription: {
      en: 'Plan, target, and evaluate search and social ad campaigns responsibly.',
      ml: 'സെർച്ച്, സോഷ്യൽ മീഡിയ പരസ്യങ്ങൾ കൃത്യമായി പ്ലാൻ ചെയ്യാനും വിലയിരുത്താനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Understanding ad auctions, CPC, and CPM',
        'Defining audience targeting and budgets',
        'Writing clear ad copy and calls to action',
        'Reading campaign conversion reports',
      ],
      ml: [
        'CPC, CPM എന്നിവയുടെ അടിസ്ഥാനം',
        'ബജറ്റും ലക്ഷ്യമിടുന്ന പ്രേക്ഷകരെയും നിശ്ചയിക്കൽ',
        'ആകർഷകമായ പരസ്യ വാചകങ്ങൾ തയ്യാറാക്കൽ',
        'പരസ്യ റിപ്പോർട്ടുകൾ വിശകലനം ചെയ്യൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },
  {
    id: 'content-marketing',
    categoryId: 'digital-marketing',
    title: { en: 'Content Marketing', ml: 'കണ്ടന്റ് മാർക്കറ്റിംഗ്' },
    shortDescription: {
      en: 'Create helpful articles, guides, and stories that earn reader trust.',
      ml: 'വായനക്കാരുടെ വിശ്വാസം നേടുന്ന ലേഖനങ്ങളും ഗൈഡുകളും നിർമ്മിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Structuring helpful educational articles',
        'Mapping content to reader questions',
        'Repurposing one guide across multiple formats',
        'Evaluating content performance over time',
      ],
      ml: [
        'ഉപകാരപ്രദമായ ലേഖനങ്ങൾ ചിട്ടപ്പെടുത്തൽ',
        'വായനക്കാരുടെ സംശയങ്ങൾക്ക് അനുസൃതമായ ഉള്ളടക്കം',
        'ഒരു ആശയം വിവിധ ഫോർമാറ്റുകളിലാക്കൽ',
        'കണ്ടന്റ് വിജയം അളക്കുന്ന രീതികൾ',
      ],
    },
    estimatedHours: 6,
  },
  {
    id: 'email-marketing',
    categoryId: 'digital-marketing',
    title: { en: 'Email Marketing', ml: 'ഇമെയിൽ മാർക്കറ്റിംഗ്' },
    shortDescription: {
      en: 'Write clear newsletters, automate welcome sequences, and track open rates.',
      ml: 'മികച്ച ന്യൂസ്‌ലെറ്ററുകളും ഓട്ടോമേറ്റഡ് ഇമെയിലുകളും തയ്യാറാക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Building permission-based subscriber lists',
        'Writing clear subject lines and readable layouts',
        'Setting up simple automated welcome sequences',
        'Understanding open, click, and unsubscribe metrics',
      ],
      ml: [
        'അനുമതിയോടെയുള്ള ഇമെയിൽ ലിസ്റ്റ് നിർമ്മാണം',
        'വ്യക്തമായ സബ്ജക്ട് ലൈനുകൾ എഴുതൽ',
        'ലളിതമായ ഓട്ടോമേഷൻ സീക്വൻസുകൾ',
        'ഓപ്പൺ റേറ്റും ക്ലിക്ക് റേറ്റും മനസ്സിലാക്കൽ',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
  },

  // 2. Multimedia
  {
    id: 'graphic-design',
    categoryId: 'multimedia',
    title: { en: 'Graphic Design', ml: 'ഗ്രാഫിക് ഡിസൈൻ' },
    shortDescription: {
      en: 'Master layout, color balance, typography, and digital design tools step by step.',
      ml: 'ലേഔട്ട്, നിറങ്ങൾ, ടൈപ്പോഗ്രാഫി, ഡിജിറ്റൽ ഡിസൈൻ ടൂളുകൾ എന്നിവ ഘട്ടം ഘട്ടമായി പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Visual hierarchy, alignment, and whitespace',
        'Color pairing and readable typography',
        'Working with layers, vectors, and export sizes',
        'Designing social posts, flyers, and thumbnails',
      ],
      ml: [
        'വിഷ്വൽ ഹൈറാർക്കിയും അലൈൻമെന്റും',
        'നിറങ്ങളുടെയും ഫോണ്ടുകളുടെയും ശരിയായ സംയോജനം',
        'ലെയറുകളും വെക്റ്ററുകളും ഉപയോഗിക്കുന്ന വിധം',
        'പോസ്റ്ററുകളും തമ്പ്‌നെയിലുകളും ഡിസൈൻ ചെയ്യൽ',
      ],
    },
    estimatedHours: 9,
    isPracticalSoftware: true,
    popular: true,
  },
  {
    id: 'video-editing',
    categoryId: 'multimedia',
    title: { en: 'Video Editing', ml: 'വീഡിയോ എഡിറ്റിംഗ്' },
    shortDescription: {
      en: 'Cut timelines, balance audio, add captions, and export crisp digital videos.',
      ml: 'ടൈംലൈൻ കട്ടിംഗ്, ശബ്ദ ക്രമീകരണം, സബ്‌ടൈറ്റിൽ, എക്സ്പോർട്ടിംഗ് എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Timeline workflow, cuts, and pacing',
        'Audio levels, noise cleanup, and background music',
        'Adding clean titles, captions, and transitions',
        'Exporting with the right resolution and bitrate',
      ],
      ml: [
        'ടൈംലൈൻ വർക്ക്‌ഫ്ലോയും കട്ടിംഗും',
        'ശബ്ദ ക്രമീകരണവും പശ്ചാത്തല സംഗീതവും',
        'ടൈറ്റിലുകളും സബ്‌ടൈറ്റിലുകളും ചേർക്കൽ',
        'ശരിയായ ക്വാളിറ്റിയിൽ വീഡിയോ എക്സ്പോർട്ട് ചെയ്യൽ',
      ],
    },
    estimatedHours: 9,
    isPracticalSoftware: true,
  },
  {
    id: 'animation',
    categoryId: 'multimedia',
    title: { en: 'Animation', ml: 'ആനിമേഷൻ' },
    shortDescription: {
      en: 'Understand keyframes, timing, easing, and 2D digital motion principles.',
      ml: 'കീഫ്രെയിമുകൾ, ടൈമിംഗ്, ഈസിംഗ്, 2D മോഷൻ തത്വങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Core animation principles: timing, spacing, and easing',
        'Setting keyframes for position, scale, and opacity',
        'Animating clean text and explainer icons',
        'Exporting smooth GIF and MP4 loops',
      ],
      ml: [
        'ടൈമിംഗ്, സ്പേസിംഗ്, ഈസിംഗ് തത്വങ്ങൾ',
        'കീഫ്രെയിമുകൾ ഉപയോഗിച്ച് ചലനം നൽകൽ',
        'ടെക്സ്റ്റും ഐക്കണുകളും ആനിമേറ്റ് ചെയ്യൽ',
        'MP4, GIF ഫോർമാറ്റുകളിൽ എക്സ്പോർട്ട് ചെയ്യൽ',
      ],
    },
    estimatedHours: 8,
    isPracticalSoftware: true,
  },
  {
    id: 'photography',
    categoryId: 'multimedia',
    title: { en: 'Photography (Digital Tools & Settings)', ml: 'ഫോട്ടോഗ്രാഫി (ഡിജിറ്റൽ സെറ്റിംഗ്സ്)' },
    shortDescription: {
      en: 'Learn digital camera settings, exposure triangle, composition, and photo editing.',
      ml: 'ക്യാമറ സെറ്റിംഗ്സ്, എക്സ്പോഷർ, കോമ്പോസിഷൻ, ഡിജിറ്റൽ ഫോട്ടോ എഡിറ്റിംഗ് എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Understanding ISO, shutter speed, and aperture controls',
        'Rule of thirds, framing, and natural light direction',
        'Smartphone pro-mode digital settings',
        'Adjusting tone, contrast, and color in digital editors',
      ],
      ml: [
        'ISO, ഷട്ടർ സ്പീഡ്, അപ്പർച്ചർ സെറ്റിംഗ്സുകൾ',
        'ഫ്രെയിമിംഗും വെളിച്ചത്തിന്റെ ദിശയും',
        'സ്മാർട്ട്ഫോൺ പ്രോ-മോഡ് ഡിജിറ്റൽ നിയന്ത്രണങ്ങൾ',
        'ഡിജിറ്റൽ എഡിറ്ററുകളിൽ നിറവും വെളിച്ചവും ക്രമീകരിക്കൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },

  // 3. Creative
  {
    id: 'ui-ux-design',
    categoryId: 'creative',
    title: { en: 'UI/UX Design', ml: 'UI/UX ഡിസൈൻ' },
    shortDescription: {
      en: 'Design intuitive mobile and web interfaces with wireframes, flows, and usability.',
      ml: 'വയർഫ്രെയിമുകളും യൂസർ ഫ്ലോകളും വഴി മികച്ച ആപ്പ്, വെബ് ഡിസൈനുകൾ തയ്യാറാക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'User flows, wireframing, and information architecture',
        'Spacing grids, components, and consistent design systems',
        'Designing accessible buttons, forms, and mobile screens',
        'Prototyping and testing designs for clarity',
      ],
      ml: [
        'യൂസർ ഫ്ലോയും വയർഫ്രെയിമിംഗും',
        'ഗ്രിഡുകളും ഡിസൈൻ സിസ്റ്റവും',
        'മൊബൈൽ സ്ക്രീനുകളും ഫോമുകളും ഡിസൈൻ ചെയ്യൽ',
        'പ്രോട്ടോടൈപ്പിംഗും യൂസബിലിറ്റി പരിശോധനയും',
      ],
    },
    estimatedHours: 10,
    isPracticalSoftware: true,
  },
  {
    id: 'ai-video-creation',
    categoryId: 'creative',
    title: { en: 'AI Video Creation', ml: 'AI വീഡിയോ നിർമ്മാണം' },
    shortDescription: {
      en: 'Write scripts, structure prompts, generate visuals, and assemble AI-assisted videos.',
      ml: 'സ്ക്രിപ്റ്റ് എഴുത്ത്, പ്രോംപ്റ്റുകൾ, വിഷ്വലുകൾ എന്നിവയിലൂടെ AI വീഡിയോകൾ നിർമ്മിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Writing concise visual storyboards and scripts',
        'Crafting clear prompts for consistent scene style',
        'Combining voiceovers, captions, and pacing',
        'Responsible disclosure and copyright awareness',
      ],
      ml: [
        'വീഡിയോ സ്ക്രിപ്റ്റും സ്റ്റോറിബോർഡും തയ്യാറാക്കൽ',
        'ദൃശ്യങ്ങൾക്കായി കൃത്യമായ പ്രോംപ്റ്റുകൾ നൽകൽ',
        'വോയ്സ്ഓവറും സബ്‌ടൈറ്റിലുകളും സംയോജിപ്പിക്കൽ',
        'ഉത്തരവാദിത്തമുള്ള AI കണ്ടന്റ് നിർമ്മാണം',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
  },
  {
    id: 'youtube-content-creation',
    categoryId: 'creative',
    title: { en: 'YouTube Content Creation', ml: 'യൂട്യൂബ് കണ്ടന്റ് ക്രിയേഷൻ' },
    shortDescription: {
      en: 'Plan topics, design clickable thumbnails, structure hooks, and grow a channel.',
      ml: 'വീഡിയോ ആശയങ്ങൾ, ആകർഷകമായ തമ്പ്‌നെയിലുകൾ, ചാനൽ വളർച്ചാ രീതികൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Choosing a focused channel topic and audience',
        'Structuring the first 30 seconds and story arc',
        'Designing readable titles and thumbnails',
        'Reading watch time and audience retention graphs',
      ],
      ml: [
        'ചാനൽ വിഷയവും പ്രേക്ഷകരെയും നിശ്ചയിക്കൽ',
        'വീഡിയോയുടെ തുടക്കവും അവതരണ രീതിയും',
        'വ്യക്തമായ ടൈറ്റിലുകളും തമ്പ്‌നെയിലുകളും',
        'വാച്ച് ടൈമും അനലിറ്റിക്സും മനസ്സിലാക്കൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },

  // 4. Accounting & Office (NO tax courses!)
  {
    id: 'accounting-basics',
    categoryId: 'accounting-office',
    title: { en: 'Accounting Basics', ml: 'അക്കൗണ്ടിംഗ് അടിസ്ഥാനം' },
    shortDescription: {
      en: 'Understand debit, credit, ledgers, cash flow, and core financial statements.',
      ml: 'ഡെബിറ്റ്, ക്രെഡിറ്റ്, ലെഡ്ജർ, ക്യാഷ് ഫ്ലോ, ബാലൻസ് ഷീറ്റ് എന്നിവ ലളിതമായി പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Assets, liabilities, equity, income, and expenses',
        'Double-entry bookkeeping with debit and credit rules',
        'Recording journal entries and preparing trial balances',
        'Reading profit & loss statements and balance sheets',
      ],
      ml: [
        'ആസ്തി, ബാധ്യത, വരുമാനം, ചെലവ് എന്നിവയുടെ അടിസ്ഥാനം',
        'ഡബിൾ എൻട്രി ബുക്ക് കീപ്പിംഗ് നിയമങ്ങൾ',
        'ജേണൽ എൻട്രികളും ട്രയൽ ബാലൻസും',
        'ലാഭ-നഷ്ട കണക്കുകളും ബാലൻസ് ഷീറ്റും വായിക്കൽ',
      ],
    },
    estimatedHours: 8,
  },
  {
    id: 'excel',
    categoryId: 'accounting-office',
    title: { en: 'Microsoft Excel', ml: 'മൈക്രോസോഫ്റ്റ് എക്സൽ' },
    shortDescription: {
      en: 'Learn formulas, lookup functions, PivotTables, charts, and clean data formatting.',
      ml: 'ഫോർമുലകൾ, ഫംഗ്ഷനുകൾ, പൈവറ്റ് ടേബിൾ, ചാർട്ടുകൾ എന്നിവ എക്സലിൽ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Cell formatting, ranges, sorting, and filtering',
        'Essential formulas: SUM, IF, COUNTIF, XLOOKUP',
        'Summarizing large tables with PivotTables',
        'Building clear charts and printable reports',
      ],
      ml: [
        'സെൽ ഫോർമാറ്റിംഗ്, സോർട്ടിംഗ്, ഫിൽട്ടറിംഗ്',
        'SUM, IF, COUNTIF, XLOOKUP ഫോർമുലകൾ',
        'പൈവറ്റ് ടേബിൾ വഴി ഡാറ്റ വിശകലനം',
        'വ്യക്തമായ ചാർട്ടുകളും റിപ്പോർട്ടുകളും നിർമ്മിക്കൽ',
      ],
    },
    estimatedHours: 9,
    isPracticalSoftware: true,
    popular: true,
  },
  {
    id: 'power-bi',
    categoryId: 'accounting-office',
    title: { en: 'Power BI', ml: 'പവർ ബിഐ (Power BI)' },
    shortDescription: {
      en: 'Connect datasets, clean tables with Power Query, and build interactive dashboards.',
      ml: 'ഡാറ്റ ശുദ്ധീകരിച്ച് ഇന്ററാക്ടീവ് ഡാഷ്‌ബോർഡുകളും റിപ്പോർട്ടുകളും നിർമ്മിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Importing and shaping spreadsheets with Power Query',
        'Relating tables cleanly in a data model',
        'Creating key KPI cards, bar charts, and slicers',
        'Organizing readable executive dashboards',
      ],
      ml: [
        'പവർ ക്വറി വഴി ഡാറ്റ തയ്യാറാക്കൽ',
        'ടേബിളുകൾ തമ്മിൽ ബന്ധിപ്പിക്കൽ',
        'KPI കാർഡുകളും ചാർട്ടുകളും സ്ലൈസറുകളും',
        'മികച്ച ബിസിനസ് ഡാഷ്‌ബോർഡുകൾ നിർമ്മിക്കൽ',
      ],
    },
    estimatedHours: 8,
    isPracticalSoftware: true,
  },
  {
    id: 'word',
    categoryId: 'accounting-office',
    title: { en: 'Microsoft Word', ml: 'മൈക്രോസോഫ്റ്റ് വേഡ്' },
    shortDescription: {
      en: 'Format professional resumes, letters, reports, tables, and page layouts.',
      ml: 'ബയോഡാറ്റ, കത്തുകൾ, റിപ്പോർട്ടുകൾ, ടേബിളുകൾ എന്നിവ ഭംഗിയായി തയ്യാറാക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Heading styles, margins, and clean page layout',
        'Creating resumes, official letters, and reports',
        'Working with tables, headers, footers, and page numbers',
        'Reviewing edits and exporting clean PDFs',
      ],
      ml: [
        'ഹെഡിംഗ് സ്റ്റൈലുകളും പേജ് ലേഔട്ടും',
        'ബയോഡാറ്റയും ഔദ്യോഗിക കത്തുകളും തയ്യാറാക്കൽ',
        'ടേബിളുകളും ഹെഡർ-ഫുട്ടറുകളും ചേർക്കൽ',
        'ശരിയായ ഫോർമാറ്റിൽ PDF എക്സ്പോർട്ട് ചെയ്യൽ',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
  },
  {
    id: 'powerpoint',
    categoryId: 'accounting-office',
    title: { en: 'Microsoft PowerPoint', ml: 'മൈക്രോസോഫ്റ്റ് പവർപോയിന്റ്' },
    shortDescription: {
      en: 'Design clear, visual presentations with slide layouts, charts, and presenter notes.',
      ml: 'ആകർഷകമായ പ്രസന്റേഷനുകളും സ്ലൈഡുകളും ലളിതമായി തയ്യാറാക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Structuring one clear message per slide',
        'Using slide masters, grids, and visual alignment',
        'Adding charts, icons, and subtle transitions',
        'Preparing presenter notes and clean handouts',
      ],
      ml: [
        'ഓരോ സ്ലൈഡിലും വ്യക്തമായ ആശയം അവതരിപ്പിക്കൽ',
        'സ്ലൈഡ് മാസ്റ്ററും അലൈൻമെന്റും ഉപയോഗിക്കൽ',
        'ചാർട്ടുകളും ഐക്കണുകളും ലളിതമായ ട്രാൻസിഷനുകളും',
        'പ്രസന്റർ നോട്ടുകൾ തയ്യാറാക്കൽ',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
  },

  // 5. Technology
  {
    id: 'computer-basics',
    categoryId: 'technology',
    title: { en: 'Computer Basics', ml: 'കമ്പ്യൂട്ടർ അടിസ്ഥാനം' },
    shortDescription: {
      en: 'Start from scratch with files, folders, browsers, email, and everyday shortcuts.',
      ml: 'ഫയലുകൾ, ഫോൾഡറുകൾ, ഇന്റർനെറ്റ്, ഇമെയിൽ, കീബോർഡ് ഷോർട്ട്കട്ടുകൾ എന്നിവ തുടക്കം മുതൽ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Understanding operating systems, files, and folders',
        'Using web browsers safely and managing bookmarks',
        'Sending professional emails with attachments',
        'Essential keyboard shortcuts that save time',
      ],
      ml: [
        'ഓപ്പറേറ്റിംഗ് സിസ്റ്റം, ഫയലുകൾ, ഫോൾഡറുകൾ',
        'വെബ് ബ്രൗസറുകൾ സുരക്ഷിതമായി ഉപയോഗിക്കൽ',
        'അറ്റാച്ച്‌മെന്റുകളോടെ ഇമെയിൽ അയക്കൽ',
        'സമയം ലാഭിക്കുന്ന കീബോർഡ് ഷോർട്ട്കട്ടുകൾ',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
    popular: true,
  },
  {
    id: 'typing',
    categoryId: 'technology',
    title: { en: 'Touch Typing', ml: 'ടൈപ്പിംഗ് പരിശീലനം' },
    shortDescription: {
      en: 'Build typing speed and accuracy with home-row finger placement and drills.',
      ml: 'വേഗത്തിലും തെറ്റില്ലാതെയും ടൈപ്പ് ചെയ്യാനുള്ള വിരൽ വിന്യാസവും പരിശീലനവും.',
    },
    whatYouWillLearn: {
      en: [
        'Proper posture and home-row finger positioning',
        'Mastering top, bottom, and number rows',
        'Building accuracy before increasing words per minute',
        'Common punctuation and coding symbols',
      ],
      ml: [
        'ശരിയായ ഇരിപ്പും ഹോം-റോ വിരൽ സ്ഥാനങ്ങളും',
        'മുകൾ, താഴ് വരികളിലെ അക്ഷര പരിശീലനം',
        'വേഗതയ്ക്കൊപ്പം കൃത്യതയും വർദ്ധിപ്പിക്കൽ',
        'ചിഹ്നങ്ങളും നമ്പറുകളും വേഗത്തിൽ ടൈപ്പ് ചെയ്യൽ',
      ],
    },
    estimatedHours: 5,
    isPracticalSoftware: true,
  },
  {
    id: 'ai-tools',
    categoryId: 'technology',
    title: { en: 'AI Tools for Everyday Work', ml: 'ദൈനംദിന ജോലികൾക്കുള്ള AI ടൂളുകൾ' },
    shortDescription: {
      en: 'Use AI assistants effectively for summarizing, writing, study, and workflows.',
      ml: 'പഠനത്തിനും ജോലികൾക്കും AI ടൂളുകൾ കൃത്യമായും സുരക്ഷിതമായും ഉപയോഗിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'How modern AI assistants work and their limits',
        'Writing clear, structured prompts with context',
        'Using AI for study notes, drafting, and spreadsheets',
        'Fact-checking outputs and protecting privacy',
      ],
      ml: [
        'AI ടൂളുകളുടെ പ്രവർത്തനവും പരിമിതികളും',
        'കൃത്യമായ പ്രോംപ്റ്റുകൾ എഴുതുന്ന വിധം',
        'പഠനത്തിനും ഓഫീസ് ജോലികൾക്കും AI ഉപയോഗിക്കൽ',
        'വിവരങ്ങൾ പരിശോധിക്കലും സ്വകാര്യത സംരക്ഷിക്കലും',
      ],
    },
    estimatedHours: 6,
    isPracticalSoftware: true,
    popular: true,
  },
  {
    id: 'web-design',
    categoryId: 'technology',
    title: { en: 'Web Design (HTML & CSS)', ml: 'വെബ് ഡിസൈൻ (HTML & CSS)' },
    shortDescription: {
      en: 'Build clean, mobile-friendly web pages from scratch with modern HTML and CSS.',
      ml: 'HTML, CSS എന്നിവ ഉപയോഗിച്ച് മൊബൈൽ സൗഹൃദ വെബ് പേജുകൾ നിർമ്മിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Semantic HTML elements, links, forms, and images',
        'Styling typography, spacing, and colors with CSS',
        'Responsive layouts using Flexbox and CSS Grid',
        'Publishing a clean static web page',
      ],
      ml: [
        'HTML ടാഗുകൾ, ലിങ്കുകൾ, ഫോമുകൾ എന്നിവ',
        'CSS വഴി നിറങ്ങളും ഫോണ്ടുകളും ക്രമീകരിക്കൽ',
        'Flexbox, Grid വഴി റെസ്പോൺസീവ് ലേഔട്ട്',
        'ഒരു ലളിതമായ വെബ്സൈറ്റ് തയ്യാറാക്കൽ',
      ],
    },
    estimatedHours: 10,
    isPracticalSoftware: true,
  },
  {
    id: 'coding',
    categoryId: 'technology',
    title: { en: 'Coding Fundamentals', ml: 'കോഡിംഗ് അടിസ്ഥാനം' },
    shortDescription: {
      en: 'Learn programming logic, variables, loops, functions, and problem-solving.',
      ml: 'പ്രോഗ്രാമിംഗ് ലോജിക്, വേരിയബിളുകൾ, ലൂപ്പുകൾ, ഫംഗ്ഷനുകൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Breaking real problems into step-by-step logic',
        'Variables, data types, conditions, and loops',
        'Writing reusable functions and working with lists',
        'Debugging common errors systematically',
      ],
      ml: [
        'പ്രശ്നങ്ങൾ ഘട്ടങ്ങളായി വിഭജിച്ച് പരിഹരിക്കൽ',
        'വേരിയബിളുകൾ, കണ്ടീഷനുകൾ, ലൂപ്പുകൾ',
        'ഫംഗ്ഷനുകളും ലിസ്റ്റുകളും ഉപയോഗിക്കൽ',
        'കോഡിലെ തെറ്റുകൾ കണ്ടെത്തി തിരുത്തൽ',
      ],
    },
    estimatedHours: 10,
    isPracticalSoftware: true,
  },
  {
    id: 'app-development',
    categoryId: 'technology',
    title: { en: 'App Development', ml: 'ആപ്പ് ഡെവലപ്‌മെന്റ്' },
    shortDescription: {
      en: 'Understand screens, state, navigation, APIs, and publishing web & mobile apps.',
      ml: 'സ്ക്രീനുകൾ, സ്റ്റേറ്റ്, നാവിഗേഷൻ, API എന്നിവ ഉപയോഗിച്ച് ആപ്പുകൾ നിർമ്മിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Component architecture and screen navigation',
        'Managing interactive state and local storage',
        'Connecting apps to backend APIs safely',
        'Testing across mobile and desktop screens',
      ],
      ml: [
        'കമ്പോണന്റുകളും സ്ക്രീൻ നാവിഗേഷനും',
        'സ്റ്റേറ്റും ഡാറ്റാ സ്റ്റോറേജും കൈകാര്യം ചെയ്യൽ',
        'ബാക്കെൻഡ് API-കളുമായി ബന്ധിപ്പിക്കൽ',
        'മൊബൈലിലും ഡെസ്ക്ടോപ്പിലും ആപ്പ് പരിശോധിക്കൽ',
      ],
    },
    estimatedHours: 11,
    isPracticalSoftware: true,
  },
  {
    id: 'vibe-coding',
    categoryId: 'technology',
    title: { en: 'Vibe Coding', ml: 'വൈബ് കോഡിംഗ് (Vibe Coding)' },
    shortDescription: {
      en: 'Collaborate with AI coding assistants to plan, prompt, test, and ship real software.',
      ml: 'AI അസിസ്റ്റന്റുകളുടെ സഹായത്തോടെ കൃത്യമായി പ്ലാൻ ചെയ്ത് സോഫ്റ്റ്‌വെയർ നിർമ്മിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Turning an idea into a clear product specification',
        'Iterating in small, testable steps with AI tools',
        'Reviewing generated code for bugs and security',
        'Deploying and maintaining your application',
      ],
      ml: [
        'ആശയങ്ങളെ വ്യക്തമായ പ്രോജക്ട് പ്ലാനാക്കൽ',
        'AI സഹായത്തോടെ ഘട്ടം ഘട്ടമായി നിർമ്മിക്കൽ',
        'കോഡിലെ പിഴവുകളും സുരക്ഷയും പരിശോധിക്കൽ',
        'ആപ്പ് പബ്ലിഷ് ചെയ്ത് പരിപാലിക്കൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },
  {
    id: 'cyber-safety',
    categoryId: 'technology',
    title: { en: 'Cyber Safety', ml: 'സൈബർ സുരക്ഷ' },
    shortDescription: {
      en: 'Protect accounts, spot phishing scams, secure devices, and browse safely online.',
      ml: 'ഓൺലൈൻ തട്ടിപ്പുകൾ തിരിച്ചറിയാനും അക്കൗണ്ടുകളും ഫോണും സുരക്ഷിതമാക്കാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Strong passwords and two-factor authentication',
        'Spotting phishing links, OTP scams, and fake messages',
        'Privacy settings on phones and social accounts',
        'Safe public Wi-Fi habits and data backups',
      ],
      ml: [
        'ശക്തമായ പാസ്‌വേഡുകളും 2FA സുരക്ഷയും',
        'വ്യാജ ലിങ്കുകളും OTP തട്ടിപ്പുകളും തിരിച്ചറിയൽ',
        'ഫോണിലെയും അക്കൗണ്ടുകളിലെയും സ്വകാര്യതാ ക്രമീകരണങ്ങൾ',
        'ഡാറ്റ ബാക്കപ്പും സുരക്ഷിത ബ്രൗസിംഗും',
      ],
    },
    estimatedHours: 5,
  },
  {
    id: 'data-analytics',
    categoryId: 'technology',
    title: { en: 'Data Analytics', ml: 'ഡാറ്റ അനലിറ്റിക്സ്' },
    shortDescription: {
      en: 'Clean datasets, spot patterns, compute key metrics, and tell clear data stories.',
      ml: 'ഡാറ്റ വൃത്തിയാക്കാനും പാറ്റേണുകൾ കണ്ടെത്താനും വ്യക്തമായ റിപ്പോർട്ടുകൾ തയ്യാറാക്കാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Asking clear questions before analyzing data',
        'Cleaning missing values, duplicates, and formats',
        'Averages, medians, percentages, and trend comparisons',
        'Choosing the right chart to communicate findings',
      ],
      ml: [
        'ഡാറ്റ വിശകലനത്തിന് മുമ്പ് ശരിയായ ചോദ്യങ്ങൾ ചോദിക്കൽ',
        'ഡാറ്റയിലെ തെറ്റുകളും ആവർത്തനങ്ങളും നീക്കം ചെയ്യൽ',
        'ശരാശരി, ശതമാനം, ട്രെൻഡുകൾ എന്നിവ കണക്കാക്കൽ',
        'വിവരങ്ങൾ വ്യക്തമാക്കാൻ ശരിയായ ചാർട്ടുകൾ തിരഞ്ഞെടുക്കൽ',
      ],
    },
    estimatedHours: 9,
    isPracticalSoftware: true,
  },

  // 6. English
  {
    id: 'english-course',
    categoryId: 'english',
    title: { en: 'English Course (Grammar, Reading & Writing)', ml: 'ഇംഗ്ലീഷ് കോഴ്സ് (വ്യാകരണം, വായന, എഴുത്ത്)' },
    shortDescription: {
      en: 'Build solid English grammar, reading comprehension, and clear everyday writing.',
      ml: 'ഇംഗ്ലീഷ് വ്യാകരണം, വായനാശേഷി, വ്യക്തമായ എഴുത്ത് എന്നിവ ഘട്ടം ഘട്ടമായി പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Parts of speech, tenses, and sentence structure',
        'Reading short passages and expanding vocabulary',
        'Writing clear paragraphs, emails, and applications',
        'Avoiding common grammar and spelling mistakes',
      ],
      ml: [
        'വ്യാകരണ നിയമങ്ങളും ടെൻസുകളും',
        'വായിച്ച് മനസ്സിലാക്കലും പുതിയ വാക്കുകൾ പഠിക്കലും',
        'കത്തുകളും ഇമെയിലുകളും ഖണ്ഡികകളും എഴുതൽ',
        'സാധാരണ ഉണ്ടാകുന്ന വ്യാകരണ തെറ്റുകൾ ഒഴിവാക്കൽ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'English',
    targetLanguageCode: 'en',
  },
  {
    id: 'spoken-english',
    categoryId: 'english',
    title: { en: 'Spoken English', ml: 'സ്പോക്കൺ ഇംഗ്ലീഷ്' },
    shortDescription: {
      en: 'Practice everyday English conversations for work, travel, interviews, and daily life.',
      ml: 'ജോലി, യാത്ര, ഇന്റർവ്യൂ, ദൈനംദിന സംഭാഷണങ്ങൾ എന്നിവയിലൂടെ ഇംഗ്ലീഷ് സംസാരിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Everyday greetings, introductions, and polite requests',
        'Asking questions and answering naturally',
        'Common phrases for shops, offices, and phone calls',
        'Speaking with clear rhythm and confidence',
      ],
      ml: [
        'ദൈനംദിന അഭിവാദ്യങ്ങളും സ്വയം പരിചയപ്പെടുത്തലും',
        'സംശയങ്ങൾ ചോദിക്കാനും മറുപടി പറയാനുമുള്ള വാക്യങ്ങൾ',
        'കടകൾ, ഓഫീസ്, ഫോൺ സംഭാഷണങ്ങൾ',
        'ആത്മവിശ്വാസത്തോടെ വ്യക്തമായി സംസാരിക്കൽ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'English',
    targetLanguageCode: 'en',
    popular: true,
  },

  // 7. Indian Languages
  {
    id: 'hindi',
    categoryId: 'indian-languages',
    title: { en: 'Hindi', ml: 'ഹിന്ദി' },
    shortDescription: {
      en: 'Learn Devanagari script, pronunciation, vocabulary, and everyday Hindi conversations.',
      ml: 'ദേവനാഗരി ലിപി, ഉച്ചാരണം, വാക്കുകൾ, ദൈനംദിന ഹിന്ദി സംഭാഷണം എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Devanagari vowels, consonants, and vowel signs',
        'Common words, numbers, and polite greetings',
        'Sentence structure and everyday verbs',
        'Real-life dialogues for travel, shops, and work',
      ],
      ml: [
        'ഹിന്ദി സ്വരങ്ങളും വ്യഞ്ജനങ്ങളും ചിഹ്നങ്ങളും',
        'നിത്യോപയോഗ വാക്കുകളും അഭിവാദ്യങ്ങളും',
        'വാക്യഘടനയും ക്രിയകളും',
        'യാത്രയിലും കടകളിലും ഉപയോഗിക്കുന്ന സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'Hindi',
    targetLanguageCode: 'hi',
  },
  {
    id: 'marathi',
    categoryId: 'indian-languages',
    title: { en: 'Marathi', ml: 'മറാത്തി' },
    shortDescription: {
      en: 'Read Marathi script, understand sounds, and hold everyday conversations.',
      ml: 'മറാത്തി ലിപിയും ഉച്ചാരണവും നിത്യജീവിത സംഭാഷണങ്ങളും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Marathi letters, sounds, and reading practice',
        'Everyday greetings, pronouns, and numbers',
        'Simple sentence building and grammar',
        'Daily conversations in markets and offices',
      ],
      ml: [
        'മറാത്തി അക്ഷരങ്ങളും ശബ്ദങ്ങളും',
        'ദൈനംദിന വാക്കുകളും സംഖ്യകളും',
        'ലളിതമായ വാക്യനിർമ്മാണം',
        'നിത്യജീവിത സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Marathi',
    targetLanguageCode: 'mr',
  },
  {
    id: 'tamil',
    categoryId: 'indian-languages',
    title: { en: 'Tamil', ml: 'തമിഴ്' },
    shortDescription: {
      en: 'Start from Tamil vowels and consonants up to fluent everyday dialogue.',
      ml: 'തമിഴ് ഉയിരെഴുത്തും മെയ്യെഴുത്തും മുതൽ നിത്യജീവിത സംഭാഷണം വരെ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Tamil Uyir, Mei, and Uyirmei letters',
        'Clear pronunciation and common everyday words',
        'Forming polite questions and answers',
        'Practical conversations for daily life',
      ],
      ml: [
        'തമിഴ് അക്ഷരമാലയും ശബ്ദങ്ങളും',
        'വ്യക്തമായ ഉച്ചാരണവും നിത്യോപയോഗ വാക്കുകളും',
        'ചോദ്യങ്ങളും മറുപടികളും രൂപപ്പെടുത്തൽ',
        'നിത്യജീവിതത്തിലെ സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'Tamil',
    targetLanguageCode: 'ta',
  },
  {
    id: 'kannada',
    categoryId: 'indian-languages',
    title: { en: 'Kannada', ml: 'കന്നഡ' },
    shortDescription: {
      en: 'Learn Kannada script, essential phrases, grammar, and practical speaking.',
      ml: 'കന്നഡ അക്ഷരങ്ങളും വാക്കുകളും പ്രായോഗിക സംഭാഷണങ്ങളും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Kannada alphabet and pronunciation guide',
        'Everyday vocabulary and polite expressions',
        'Basic grammar and sentence formation',
        'Conversations for Bengaluru/Karnataka daily life',
      ],
      ml: [
        'കന്നഡ അക്ഷരമാലയും ഉച്ചാരണവും',
        'നിത്യോപയോഗ വാക്കുകളും ശൈലികളും',
        'അടിസ്ഥാന വ്യാകരണവും വാക്യഘടനയും',
        'യാത്രയ്ക്കും ജോലിക്കുമുള്ള സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Kannada',
    targetLanguageCode: 'kn',
  },
  {
    id: 'malayalam',
    categoryId: 'indian-languages',
    title: { en: 'Malayalam', ml: 'മലയാളം' },
    shortDescription: {
      en: 'Master Malayalam script, chillu letters, reading fluency, and natural conversation.',
      ml: 'മലയാള അക്ഷരമാല, ചില്ലക്ഷരങ്ങൾ, വായന, ശുദ്ധമായ സംഭാഷണം എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Swarangal, vyanjanangal, and chillu letters',
        'Joining signs (chihnangal) and reading words',
        'Grammar, polite forms, and sentence rhythm',
        'Everyday conversations with cultural clarity',
      ],
      ml: [
        'സ്വരങ്ങളും വ്യഞ്ജനങ്ങളും ചില്ലക്ഷരങ്ങളും',
        'ചിഹ്നങ്ങളും കൂട്ടക്ഷര വായനയും',
        'വ്യാകരണവും ആദരസൂചക പ്രയോഗങ്ങളും',
        'ദൈനംദിന സംഭാഷണ പരിശീലനം',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'Malayalam',
    targetLanguageCode: 'ml',
  },
  {
    id: 'telugu',
    categoryId: 'indian-languages',
    title: { en: 'Telugu', ml: 'തെലുങ്ക്' },
    shortDescription: {
      en: 'Learn Telugu script, vowel combinations, grammar, and everyday conversation.',
      ml: 'തെലുങ്ക് അക്ഷരമാല, ഉച്ചാരണം, വ്യാകരണം, സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Achulu (vowels) and Hallulu (consonants)',
        'Common words, numbers, and polite forms',
        'Everyday sentence building',
        'Practical speaking for travel and work',
      ],
      ml: [
        'തെലുങ്ക് സ്വരങ്ങളും വ്യഞ്ജനങ്ങളും',
        'നിത്യോപയോഗ വാക്കുകളും സംഖ്യകളും',
        'ലളിതമായ വാക്യനിർമ്മാണം',
        'പ്രായോഗിക സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Telugu',
    targetLanguageCode: 'te',
  },
  {
    id: 'bengali',
    categoryId: 'indian-languages',
    title: { en: 'Bengali', ml: 'ബംഗാളി' },
    shortDescription: {
      en: 'Explore Bengali script, gentle sounds, vocabulary, and everyday dialogue.',
      ml: 'ബംഗാളി ലിപി, ശബ്ദങ്ങൾ, വാക്കുകൾ, ദൈനംദിന സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Bengali vowels, consonants, and matra signs',
        'Pronunciation and everyday phrases',
        'Core grammar and respectful pronouns',
        'Conversational practice for daily situations',
      ],
      ml: [
        'ബംഗാളി അക്ഷരങ്ങളും മാത്രാ ചിഹ്നങ്ങളും',
        'ഉച്ചാരണവും നിത്യോപയോഗ വാക്യങ്ങളും',
        'അടിസ്ഥാന വ്യാകരണം',
        'ദൈനംദിന സംഭാഷണ പരിശീലനം',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Bengali',
    targetLanguageCode: 'bn',
  },
  {
    id: 'gujarati',
    categoryId: 'indian-languages',
    title: { en: 'Gujarati', ml: 'ഗുജറാത്തി' },
    shortDescription: {
      en: 'Learn Gujarati script, business-friendly phrases, and daily conversation.',
      ml: 'ഗുജറാത്തി അക്ഷരമാലയും നിത്യജീവിത, വ്യാപാര സംഭാഷണങ്ങളും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Gujarati script and pronunciation basics',
        'Everyday greetings and polite phrases',
        'Numbers, shopping, and simple sentences',
        'Practical daily dialogue',
      ],
      ml: [
        'ഗുജറാത്തി ലിപിയും ഉച്ചാരണവും',
        'അഭിവാദ്യങ്ങളും നിത്യോപയോഗ വാക്കുകളും',
        'സംഖ്യകളും ലളിത വാക്യങ്ങളും',
        'പ്രായോഗിക സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Gujarati',
    targetLanguageCode: 'gu',
  },
  {
    id: 'punjabi',
    categoryId: 'indian-languages',
    title: { en: 'Punjabi', ml: 'പഞ്ചാബി' },
    shortDescription: {
      en: 'Learn Gurmukhi script, lively expressions, and everyday Punjabi conversation.',
      ml: 'ഗുരുമുഖി ലിപി, ഉച്ചാരണം, നിത്യജീവിത പഞ്ചാബി സംഭാഷണം എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Gurmukhi alphabet and vowel sounds',
        'Warm greetings and common vocabulary',
        'Sentence patterns and everyday verbs',
        'Conversations with family, shops, and travel',
      ],
      ml: [
        'ഗുരുമുഖി അക്ഷരമാലയും ശബ്ദങ്ങളും',
        'അഭിവാദ്യങ്ങളും സാധാരണ വാക്കുകളും',
        'വാക്യഘടനയും ക്രിയകളും',
        'ദൈനംദിന സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 9,
    isLanguageCourse: true,
    targetLanguageName: 'Punjabi',
    targetLanguageCode: 'pa',
  },
  {
    id: 'urdu',
    categoryId: 'indian-languages',
    title: { en: 'Urdu', ml: 'ഉർദു' },
    shortDescription: {
      en: 'Learn right-to-left Urdu script, graceful expressions, and daily conversation.',
      ml: 'വലത്തുനിന്ന് ഇടത്തോട്ടുള്ള ഉർദു ലിപിയും ഭാഷാശൈലികളും സംഭാഷണവും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Urdu alphabet and connected letter forms (RTL)',
        'Polite greetings and expressive vocabulary',
        'Grammar and sentence flow',
        'Everyday spoken dialogues',
      ],
      ml: [
        'ഉർദു അക്ഷരമാലയും അക്ഷരങ്ങൾ കൂട്ടിച്ചേർക്കലും',
        'ആദരസൂചക പ്രയോഗങ്ങളും വാക്കുകളും',
        'വ്യാകരണവും വാക്യഘടനയും',
        'നിത്യജീവിത സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'Urdu',
    targetLanguageCode: 'ur',
    isRtlLanguage: true,
  },

  // 8. Foreign Languages
  {
    id: 'arabic',
    categoryId: 'foreign-languages',
    title: { en: 'Arabic', ml: 'അറബിക്' },
    shortDescription: {
      en: 'Learn Arabic alphabet, right-to-left reading, pronunciation, and practical dialogue.',
      ml: 'അറബിക് അക്ഷരമാല, വായന, ഉച്ചാരണം, പ്രായോഗിക സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Arabic letters in isolated, initial, medial, and final forms',
        'Short and long vowels (Harakat) and pronunciation',
        'Core grammar, pronouns, and polite expressions',
        'Everyday conversations for travel, work, and greetings',
      ],
      ml: [
        'അറബിക് അക്ഷരങ്ങളുടെ വിവിധ രൂപങ്ങൾ',
        'ഹറകത്തുകളും ശരിയായ ഉച്ചാരണവും',
        'അടിസ്ഥാന വ്യാകരണവും അഭിവാദ്യങ്ങളും',
        'ജോലിക്കും യാത്രയ്ക്കും വേണ്ട സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 12,
    isLanguageCourse: true,
    targetLanguageName: 'Arabic',
    targetLanguageCode: 'ar',
    isRtlLanguage: true,
    popular: true,
  },
  {
    id: 'french',
    categoryId: 'foreign-languages',
    title: { en: 'French', ml: 'ഫ്രഞ്ച്' },
    shortDescription: {
      en: 'Master French sounds, accents, essential grammar, and everyday conversations.',
      ml: 'ഫ്രഞ്ച് ഉച്ചാരണം, വ്യാകരണം, ദൈനംദിന സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'French alphabet, nasal sounds, and accent marks',
        'Greetings, articles, and everyday nouns',
        'Present tense verbs and polite questions',
        'Dialogues for cafes, travel, and introductions',
      ],
      ml: [
        'ഫ്രഞ്ച് അക്ഷരങ്ങളും ശബ്ദങ്ങളും ഉച്ചാരണവും',
        'അഭിവാദ്യങ്ങളും നിത്യോപയോഗ വാക്കുകളും',
        'പ്രധാന ക്രിയകളും ചോദ്യരൂപങ്ങളും',
        'യാത്രയ്ക്കും പരിചയപ്പെടലിനുമുള്ള സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'French',
    targetLanguageCode: 'fr',
  },
  {
    id: 'german',
    categoryId: 'foreign-languages',
    title: { en: 'German', ml: 'ജർമ്മൻ' },
    shortDescription: {
      en: 'Build a strong base in German pronunciation, sentence order, and real dialogues.',
      ml: 'ജർമ്മൻ ഉച്ചാരണം, വാക്യഘടന, തൊഴിൽ-പഠന സംഭാഷണങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'German alphabet, umlauts, and pronunciation rules',
        'Articles (der, die, das) and everyday words',
        'Verb position and simple sentence building',
        'Practical dialogues for study and workplace',
      ],
      ml: [
        'ജർമ്മൻ അക്ഷരങ്ങളും ഉച്ചാരണ നിയമങ്ങളും',
        'അടിസ്ഥാന വാക്കുകളും ആർട്ടിക്കിളുകളും',
        'വാക്യങ്ങളിലെ ക്രിയാസ്ഥാനം',
        'പഠനത്തിനും ജോലിക്കും വേണ്ട സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 11,
    isLanguageCourse: true,
    targetLanguageName: 'German',
    targetLanguageCode: 'de',
  },
  {
    id: 'japanese',
    categoryId: 'foreign-languages',
    title: { en: 'Japanese', ml: 'ജാപ്പനീസ്' },
    shortDescription: {
      en: 'Start with Hiragana and Katakana, polite phrases, and everyday Japanese speaking.',
      ml: 'ഹിരാഗാന, കതക്കാന ലിപികളും മാന്യമായ ജാപ്പനീസ് സംഭാഷണങ്ങളും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Hiragana and Katakana syllabaries step by step',
        'Pronunciation, pitch, and polite greetings',
        'Core particles (wa, ga, o, ni) and sentence order',
        'Real-life expressions for travel and daily life',
      ],
      ml: [
        'ഹിരാഗാന, കതക്കാന അക്ഷരങ്ങൾ',
        'ഉച്ചാരണവും മാന്യമായ അഭിവാദ്യങ്ങളും',
        'അടിസ്ഥാന വ്യാകരണവും വാക്യഘടനയും',
        'യാത്രയിലും നിത്യജീവിതത്തിലുമുള്ള സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 12,
    isLanguageCourse: true,
    targetLanguageName: 'Japanese',
    targetLanguageCode: 'ja',
  },
  {
    id: 'spanish',
    categoryId: 'foreign-languages',
    title: { en: 'Spanish', ml: 'സ്പാനിഷ്' },
    shortDescription: {
      en: 'Learn phonetic Spanish reading, verb patterns, and friendly daily conversation.',
      ml: 'സ്പാനിഷ് വായന, ഉച്ചാരണം, ക്രിയാരൂപങ്ങൾ, ദൈനംദിന സംഭാഷണം എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Spanish alphabet and consistent phonetic pronunciation',
        'Greetings, numbers, and everyday nouns',
        'Common verbs (ser, estar, tener) in conversation',
        'Travel, shopping, and daily dialogues',
      ],
      ml: [
        'സ്പാനിഷ് അക്ഷരങ്ങളും ലളിതമായ ഉച്ചാരണവും',
        'നിത്യോപയോഗ വാക്കുകളും സംഖ്യകളും',
        'പ്രധാന ക്രിയകളും വാക്യനിർമ്മാണവും',
        'യാത്രയ്ക്കും സംസാരത്തിനുമുള്ള ഡയലോഗുകൾ',
      ],
    },
    estimatedHours: 10,
    isLanguageCourse: true,
    targetLanguageName: 'Spanish',
    targetLanguageCode: 'es',
  },
  {
    id: 'chinese',
    categoryId: 'foreign-languages',
    title: { en: 'Chinese (Mandarin)', ml: 'ചൈനീസ് (മാൻഡരിൻ)' },
    shortDescription: {
      en: 'Learn Pinyin, the four tones, essential characters, and daily Mandarin speech.',
      ml: 'പിൻയിൻ, നാല് സ്വരങ്ങൾ (Tones), അടിസ്ഥാന അക്ഷരങ്ങൾ, സംഭാഷണം എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Pinyin sounds and mastering the four Mandarin tones',
        'Recognizing high-frequency characters and radicals',
        'Simple sentence order and measure words',
        'Everyday greetings, numbers, and shopping dialogues',
      ],
      ml: [
        'പിൻയിനും നാല് സ്വരവ്യതിയാനങ്ങളും',
        'പ്രധാന ചൈനീസ് അക്ഷരങ്ങൾ തിരിച്ചറിയൽ',
        'ലളിതമായ വാക്യഘടന',
        'നിത്യോപയോഗ സംഭാഷണങ്ങൾ',
      ],
    },
    estimatedHours: 12,
    isLanguageCourse: true,
    targetLanguageName: 'Chinese',
    targetLanguageCode: 'zh',
  },
  {
    id: 'korean',
    categoryId: 'foreign-languages',
    title: { en: 'Korean', ml: 'കൊറിയൻ' },
    shortDescription: {
      en: 'Read Hangul syllable blocks, learn polite speech levels, and hold conversations.',
      ml: 'ഹംഗുൽ (Hangul) ലിപിയും കൊറിയൻ ഉച്ചാരണവും ദൈനംദിന സംഭാഷണങ്ങളും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Hangul consonants, vowels, and syllable blocks',
        'Natural pronunciation and batchim rules',
        'Polite endings and core particles',
        'Practical everyday Korean conversations',
      ],
      ml: [
        'ഹംഗുൽ അക്ഷരങ്ങളും സിലബിൾ ബ്ലോക്കുകളും',
        'ശരിയായ ഉച്ചാരണ നിയമങ്ങൾ',
        'മാന്യമായ സംഭാഷണ രീതികൾ',
        'ദൈനംദിന കൊറിയൻ ഡയലോഗുകൾ',
      ],
    },
    estimatedHours: 11,
    isLanguageCourse: true,
    targetLanguageName: 'Korean',
    targetLanguageCode: 'ko',
  },

  // 9. Business
  {
    id: 'freelancing',
    categoryId: 'business',
    title: { en: 'Freelancing', ml: 'ഫ്രീലാൻസിംഗ്' },
    shortDescription: {
      en: 'Package digital skills, build a portfolio, price projects, and communicate with clients.',
      ml: 'ഡിജിറ്റൽ കഴിവുകൾ പ്രോജക്ടുകളാക്കി പോർട്ട്ഫോളിയോയും ക്ലയന്റ് ആശയവിനിമയവും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Choosing a clear digital service niche',
        'Creating portfolio samples from scratch',
        'Writing clear proposals and setting scope',
        'Managing timelines, revisions, and client trust',
      ],
      ml: [
        'അനുയോജ്യമായ ഡിജിറ്റൽ സേവന മേഖല തിരഞ്ഞെടുക്കൽ',
        'മികച്ച പോർട്ട്ഫോളിയോ സാമ്പിളുകൾ തയ്യാറാക്കൽ',
        'വ്യക്തമായ പ്രൊപ്പോസലുകൾ എഴുതൽ',
        'സമയക്രമവും ക്ലയന്റ് ബന്ധവും നിലനിർത്തൽ',
      ],
    },
    estimatedHours: 7,
  },
  {
    id: 'starting-a-business',
    categoryId: 'business',
    title: { en: 'Starting a Business', ml: 'ഒരു ബിസിനസ് തുടങ്ങാം' },
    shortDescription: {
      en: 'Validate ideas, understand customer needs, plan unit economics, and launch lean.',
      ml: 'ബിസിനസ് ആശയങ്ങൾ പരിശോധിക്കാനും ഉപഭോക്താക്കളെ മനസ്സിലാക്കാനും പ്ലാൻ ചെയ്യാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Identifying real problems worth solving',
        'Testing an idea cheaply before building big',
        'Basic pricing, costs, and break-even thinking',
        'Acquiring and keeping your first customers',
      ],
      ml: [
        'യഥാർത്ഥ ആവശ്യങ്ങൾ കണ്ടെത്തൽ',
        'കുറഞ്ഞ ചെലവിൽ ആശയം പരീക്ഷിച്ചു നോക്കൽ',
        'വിലനിർണ്ണയവും ചെലവും ലാഭവും കണക്കാക്കൽ',
        'ആദ്യ ഉപഭോക്താക്കളെ നേടുന്ന വിധം',
      ],
    },
    estimatedHours: 8,
  },
  {
    id: 'e-commerce',
    categoryId: 'business',
    title: { en: 'E-commerce', ml: 'ഇ-കൊമേഴ്സ്' },
    shortDescription: {
      en: 'Set up online product listings, clear descriptions, store UX, and order workflows.',
      ml: 'ഓൺലൈൻ സ്റ്റോറുകൾ, പ്രൊഡക്ട് ലിസ്റ്റിംഗ്, ഓർഡർ മാനേജ്മെന്റ് എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Structuring product pages that build trust',
        'Inventory, shipping workflows, and return policies',
        'Driving store traffic through search and social',
        'Tracking cart conversion and repeat buyers',
      ],
      ml: [
        'വിശ്വാസ്യതയുള്ള പ്രൊഡക്ട് പേജുകൾ തയ്യാറാക്കൽ',
        'സ്റ്റോക്കും ഡെലിവറി രീതികളും ക്രമീകരിക്കൽ',
        'സ്റ്റോറിലേക്ക് സന്ദർശകരെ എത്തിക്കൽ',
        'വില്പനയും ആവർത്തിച്ചുള്ള ഓർഡറുകളും വർദ്ധിപ്പിക്കൽ',
      ],
    },
    estimatedHours: 7,
    isPracticalSoftware: true,
  },
  {
    id: 'sales',
    categoryId: 'business',
    title: { en: 'Sales', ml: 'സെയിൽസ്' },
    shortDescription: {
      en: 'Listen actively, explain value clearly, handle objections, and close ethically.',
      ml: 'ഉപഭോക്താവിനെ കേട്ട്, ഉൽപ്പന്നത്തിന്റെ മൂല്യം വ്യക്തമാക്കി മികച്ച വില്പന നടത്താൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Understanding buyer needs through good questions',
        'Presenting benefits instead of only features',
        'Responding calmly to common objections',
        'Following up politely and closing clearly',
      ],
      ml: [
        'ശരിയായ ചോദ്യങ്ങളിലൂടെ ആവശ്യം മനസ്സിലാക്കൽ',
        'ഉൽപ്പന്നത്തിന്റെ ഗുണങ്ങൾ വ്യക്തമായി അവതരിപ്പിക്കൽ',
        'സംശയങ്ങൾക്ക് ശാന്തമായി മറുപടി നൽകൽ',
        'മാന്യമായ ഫോളോ-അപ്പ് രീതികൾ',
      ],
    },
    estimatedHours: 6,
  },
  {
    id: 'customer-service',
    categoryId: 'business',
    title: { en: 'Customer Service', ml: 'കസ്റ്റമർ സർവീസ്' },
    shortDescription: {
      en: 'Deliver empathetic, clear support across chat, email, and phone channels.',
      ml: 'ചാറ്റ്, ഇമെയിൽ, ഫോൺ വഴിയുള്ള ഉപഭോക്തൃ സേവനം മികവോടെ ചെയ്യാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Active listening and empathetic tone',
        'Writing clear, helpful support replies',
        'De-escalating frustrated customers calmly',
        'Turning feedback into better service',
      ],
      ml: [
        'ശ്രദ്ധയോടെ കേൾക്കലും സൗഹൃദപരമായ ഇടപെടലും',
        'വ്യക്തമായ സപ്പോർട്ട് സന്ദേശങ്ങൾ എഴുതൽ',
        'പ്രശ്നങ്ങൾ ശാന്തമായി പരിഹരിക്കുന്ന വിധം',
        'ഫീഡ്ബാക്കിലൂടെ സേവനം മെച്ചപ്പെടുത്തൽ',
      ],
    },
    estimatedHours: 5,
  },
  {
    id: 'project-management',
    categoryId: 'business',
    title: { en: 'Project Management', ml: 'പ്രോജക്ട് മാനേജ്മെന്റ്' },
    shortDescription: {
      en: 'Plan scopes, break down tasks, manage deadlines, and coordinate teams digitally.',
      ml: 'ടാസ്കുകൾ വിഭജിക്കാനും സമയബന്ധിതമായി പ്രോജക്ടുകൾ പൂർത്തിയാക്കാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Defining clear goals, scope, and milestones',
        'Breaking large work into trackable tasks',
        'Managing risks, blockers, and team updates',
        'Using digital boards and timelines effectively',
      ],
      ml: [
        'ലക്ഷ്യങ്ങളും പ്രോജക്ട് ഘട്ടങ്ങളും നിശ്ചയിക്കൽ',
        'വലിയ ജോലികൾ ചെറിയ ടാസ്കുകളാക്കൽ',
        'തടസ്സങ്ങളും സമയക്രമവും കൈകാര്യം ചെയ്യൽ',
        'ഡിജിറ്റൽ ടാസ്ക് ബോർഡുകൾ ഉപയോഗിക്കൽ',
      ],
    },
    estimatedHours: 8,
    isPracticalSoftware: true,
  },

  // 10. Life Skills
  {
    id: 'interview-skills',
    categoryId: 'life-skills',
    title: { en: 'Interview Skills', ml: 'ഇന്റർവ്യൂ മികവ്' },
    shortDescription: {
      en: 'Prepare strong answers, structure examples with STAR, and handle video interviews.',
      ml: 'ആത്മവിശ്വാസത്തോടെ ഇന്റർവ്യൂ ചോദ്യങ്ങൾക്ക് മറുപടി നൽകാനും വീഡിയോ ഇന്റർവ്യൂ ജയിക്കാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Answering "Tell me about yourself" clearly',
        'Using the STAR method for real examples',
        'Preparing for online video interviews',
        'Smart questions to ask the interviewer',
      ],
      ml: [
        '"Tell me about yourself" ചോദ്യത്തിന് മികച്ച മറുപടി',
        'STAR രീതിയിൽ അനുഭവങ്ങൾ വിവരിക്കൽ',
        'ഓൺലൈൻ വീഡിയോ ഇന്റർവ്യൂ തയ്യാറെടുപ്പ്',
        'ഇന്റർവ്യൂവിന് ശേഷം ചോദിക്കേണ്ട നല്ല ചോദ്യങ്ങൾ',
      ],
    },
    estimatedHours: 6,
    popular: true,
  },
  {
    id: 'personality-development',
    categoryId: 'life-skills',
    title: { en: 'Personality Development', ml: 'വ്യക്തിത്വ വികസനം' },
    shortDescription: {
      en: 'Build self-confidence, positive habits, emotional awareness, and respectful communication.',
      ml: 'ആത്മവിശ്വാസം, നല്ല ശീലങ്ങൾ, ആശയവിനിമയ മികവ് എന്നിവ വളർത്താം.',
    },
    whatYouWillLearn: {
      en: [
        'Understanding strengths and building daily confidence',
        'Active listening and respectful communication',
        'Managing stress and handling constructive feedback',
        'Developing a growth-oriented mindset',
      ],
      ml: [
        'സ്വന്തം കഴിവുകൾ തിരിച്ചറിയലും ആത്മവിശ്വാസവും',
        'ശ്രദ്ധയോടെയുള്ള സംസാരവും കേൾവിയും',
        'സമ്മർദ്ദം നിയന്ത്രിക്കലും വിമർശനങ്ങൾ സ്വീകരിക്കലും',
        'തുടർച്ചയായ സ്വയം വികസന ശീലങ്ങൾ',
      ],
    },
    estimatedHours: 6,
  },
  {
    id: 'public-speaking',
    categoryId: 'life-skills',
    title: { en: 'Public Speaking', ml: 'പ്രസംഗ കല (Public Speaking)' },
    shortDescription: {
      en: 'Organize clear speeches, manage stage nervousness, and speak persuasively.',
      ml: 'സഭാകമ്പം മാറ്റി ആശയങ്ങൾ വ്യക്തമായും ആകർഷകമായും അവതരിപ്പിക്കാൻ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Structuring a memorable opening, body, and closing',
        'Voice pace, pauses, and clear articulation',
        'Calming nervousness before speaking',
        'Engaging audiences in online and in-person talks',
      ],
      ml: [
        'പ്രസംഗത്തിന്റെ തുടക്കം, ഉള്ളടക്കം, ഉപസംഹാരം',
        'ശബ്ദ നിയന്ത്രണവും വ്യക്തമായ ഉച്ചാരണവും',
        'സഭാകമ്പം കുറയ്ക്കാനുള്ള പ്രായോഗിക വഴികൾ',
        'കേൾവിക്കാരുടെ ശ്രദ്ധ പിടിച്ചുനിർത്തൽ',
      ],
    },
    estimatedHours: 6,
  },
  {
    id: 'time-management',
    categoryId: 'life-skills',
    title: { en: 'Time Management', ml: 'സമയ നിയന്ത്രണം' },
    shortDescription: {
      en: 'Prioritize what matters, overcome procrastination, and design focused daily routines.',
      ml: 'മുൻഗണനകൾ നിശ്ചയിക്കാനും മടി മാറ്റാനും ദൈനംദിന സമയക്രമം തയ്യാറാക്കാനും പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Separating urgent tasks from truly important ones',
        'Time-blocking and focused deep-work sessions',
        'Reducing digital distractions peacefully',
        'Building realistic weekly plans you can stick to',
      ],
      ml: [
        'പ്രധാനപ്പെട്ടതും അടിയന്തിരവുമായ ജോലികൾ വേർതിരിക്കൽ',
        'ടൈം-ബ്ലോക്കിംഗ് വഴി ഏകാഗ്രത വർദ്ധിപ്പിക്കൽ',
        'മൊബൈൽ/ഡിജിറ്റൽ ശ്രദ്ധാഭംഗം കുറയ്ക്കൽ',
        'പാലിക്കാവുന്ന പ്രതിവാര പ്ലാനുകൾ തയ്യാറാക്കൽ',
      ],
    },
    estimatedHours: 5,
  },
  {
    id: 'money-management',
    categoryId: 'life-skills',
    title: { en: 'Money Management', ml: 'ധന നിയന്ത്രണം (Money Management)' },
    shortDescription: {
      en: 'Learn budgeting, emergency savings, avoiding debt traps, and smart financial habits.',
      ml: 'ബജറ്റ് തയ്യാറാക്കൽ, സമ്പാദ്യം, കടക്കെണി ഒഴിവാക്കൽ, മികച്ച സാമ്പത്തിക ശീലങ്ങൾ എന്നിവ പഠിക്കാം.',
    },
    whatYouWillLearn: {
      en: [
        'Tracking income, needs, and wants honestly',
        'Building an emergency fund step by step',
        'Understanding interest, loans, and avoiding debt traps',
        'Planning short-term and long-term savings goals',
      ],
      ml: [
        'വരുമാനവും ആവശ്യങ്ങളും അനാവശ്യ ചെലവുകളും വേർതിരിക്കൽ',
        'എമർജൻസി ഫണ്ട് രൂപീകരിക്കൽ',
        'പലിശയും വായ്പാ കെണികളും മനസ്സിലാക്കൽ',
        'ഹ്രസ്വകാല, ദീർഘകാല സമ്പാദ്യ ലക്ഷ്യങ്ങൾ',
      ],
    },
    estimatedHours: 6,
  },
];

export function getCourseById(id: string): Course | undefined {
  return COURSES.find((c) => c.id === id);
}

export function getCategoryById(id: string): Category | undefined {
  return CATEGORIES.find((c) => c.id === id);
}
