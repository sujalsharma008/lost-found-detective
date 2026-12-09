import type { SeedPayload } from '@/lib/repositories/types';
import {
  calculateLocationScore,
  calculateTimeScore,
  computeCompositeMatchScore,
} from '@/lib/services/scoring';
import { computeExtractionContentHash } from '@/lib/agents/extraction-agent';
import type { ItemReport, MatchRecord } from '@/lib/types/domain';

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 60 * 60 * 1000).toISOString();
}

export function createSeedPayload(): SeedPayload {
  const items: ItemReport[] = [
    // === 6 LOST ITEMS ===
    {
      id: 'lost-1',
      type: 'lost',
      title: 'Space Gray MacBook Pro 14"',
      description:
        'Left my 14-inch Space Gray Apple MacBook Pro on a desk on the 2nd floor of the Main Library. It has a holographic rocket sticker on the top lid and a blue webcam slider.',
      location: 'main-library',
      occurredAt: hoursAgo(5),
      createdAt: hoursAgo(4.5),
      status: 'Matched',
      reporterName: 'Maya Chen',
      imageDataUrl: '/demo/laptop.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Electronics',
        colour: 'Space Gray',
        brand: 'Apple',
        uniqueMarks: ['Holographic rocket sticker on lid', 'Blue webcam slider'],
        summary: 'Space Gray Apple MacBook Pro 14-inch with holographic rocket sticker and blue webcam cover.',
        hiddenDetails: ['Holographic rocket sticker on top lid', 'Blue plastic webcam slider'],
      },
    },
    {
      id: 'lost-2',
      type: 'lost',
      title: 'Navy Hydro Flask 32oz Bottle',
      description:
        'Dropped my navy blue 32oz Hydro Flask near the basketball courts in the Sports Center. Has a yellow smiley sticker near the bottom and a small dent on the base rim.',
      location: 'sports-center',
      occurredAt: hoursAgo(18),
      createdAt: hoursAgo(17),
      status: 'Verification Pending',
      reporterName: 'Jordan Patel',
      imageDataUrl: '/demo/bottle.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Water Bottle',
        colour: 'Navy Blue',
        brand: 'Hydro Flask',
        uniqueMarks: ['Yellow smiley sticker near base', 'Dent on bottom rim'],
        summary: 'Navy blue 32oz Hydro Flask insulated bottle with yellow sticker and dented bottom rim.',
        hiddenDetails: ['Yellow smiley sticker', 'Small dent on base rim'],
      },
    },
    {
      id: 'lost-3',
      type: 'lost',
      title: 'AirPods Pro in Orange Silicone Case',
      description:
        'Lost my Apple AirPods Pro inside a bright orange silicone protective case with a brass carabiner clip at Bean & Bytes Café.',
      location: 'campus-cafe',
      occurredAt: hoursAgo(26),
      createdAt: hoursAgo(25),
      status: 'Verified',
      reporterName: 'Samira Khan',
      imageDataUrl: '/demo/earbuds.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Electronics',
        colour: 'Orange / White',
        brand: 'Apple',
        uniqueMarks: ['Bright orange silicone case', 'Brass carabiner clip'],
        summary: 'Apple AirPods Pro in an orange silicone case with a brass carabiner clip.',
        hiddenDetails: ['Brass carabiner clip', 'Initials SK inside lid'],
      },
      pickupLocation: 'Student Union Info Desk (Ground Floor)',
      pickupCode: 'LFD-4821-309',
    },
    {
      id: 'lost-4',
      type: 'lost',
      title: 'Tortoiseshell Ray-Ban Glasses',
      description:
        'Misplaced tortoiseshell brown Ray-Ban Wayfarer prescription glasses in a dark brown hard case somewhere near Engineering Hall.',
      location: 'engineering-hall',
      occurredAt: hoursAgo(48),
      createdAt: hoursAgo(47),
      status: 'Recovered',
      reporterName: 'Liam O’Connor',
      imageDataUrl: '/demo/glasses.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Eyewear',
        colour: 'Tortoiseshell Brown',
        brand: 'Ray-Ban',
        uniqueMarks: ['Dark brown hard case', 'Prescription lenses'],
        summary: 'Tortoiseshell brown Ray-Ban Wayfarer prescription glasses inside a brown hard case.',
        hiddenDetails: ['Dark brown hard case', 'Blue OptiCare lens cloth'],
      },
      pickupLocation: 'Campus Safety Kiosk (North Quad)',
      pickupCode: 'LFD-1190-814',
    },
    {
      id: 'lost-5',
      type: 'lost',
      title: 'Black Leather Bifold Wallet',
      description:
        'Lost a slim black Fossil leather bifold wallet after the evening lecture at the Performing Arts Auditorium. Contains a library card and transit pass.',
      location: 'auditorium',
      occurredAt: hoursAgo(10),
      createdAt: hoursAgo(9.5),
      status: 'Reported',
      reporterName: 'Elena Alvarez',
      imageDataUrl: '/demo/wallet.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Wallet & ID',
        colour: 'Black',
        brand: 'Fossil',
        uniqueMarks: ['Slim leather bifold', 'Contains transit pass and library card'],
        summary: 'Black Fossil leather bifold wallet containing a library card and transit pass.',
        hiddenDetails: ['Library card and campus transit pass inside'],
      },
    },
    {
      id: 'lost-6',
      type: 'lost',
      title: 'Silver Casio Digital Watch',
      description:
        'My silver stainless steel Casio vintage digital wristwatch slipped off its clasp near the Campus Bus & Shuttle Hub.',
      location: 'transit-hub',
      occurredAt: hoursAgo(6),
      createdAt: hoursAgo(5.5),
      status: 'Reported',
      reporterName: 'Noah Brooks',
      imageDataUrl: '/demo/watch.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      extracted: {
        category: 'Accessories',
        colour: 'Silver',
        brand: 'Casio',
        uniqueMarks: ['Stainless steel mesh strap', 'Slightly loose clasp'],
        summary: 'Silver stainless steel Casio vintage digital watch with loose clasp.',
        hiddenDetails: ['Clasp latch slightly bent'],
      },
    },

    // === 6 FOUND ITEMS ===
    {
      id: 'found-1',
      type: 'found',
      title: 'Apple MacBook Pro 14" (Space Gray)',
      description:
        'Found an unattended 14-inch Space Gray MacBook Pro on a quiet study table on the 2nd floor of Main Library. Turned in to the lobby desk.',
      location: 'main-library',
      occurredAt: hoursAgo(3),
      createdAt: hoursAgo(2.8),
      status: 'Matched',
      reporterName: 'Library Desk Staff',
      imageDataUrl: '/demo/laptop.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Holographic rocket/planet sticker on lid, blue plastic webcam cover, mountain lake lockscreen, small scuff near left USB-C port.',
      extracted: {
        category: 'Electronics',
        colour: 'Space Gray',
        brand: 'Apple',
        uniqueMarks: ['14-inch aluminum body', 'Sticker on lid'],
        summary: 'Space Gray 14-inch Apple MacBook Pro found unattended on 2nd floor of Main Library.',
        hiddenDetails: [
          'Holographic rocket sticker on top lid',
          'Blue plastic webcam cover over camera',
          'Mountain lake lock screen wallpaper',
          'Small scuff near left USB-C port',
        ],
      },
    },
    {
      id: 'found-2',
      type: 'found',
      title: 'Navy 32oz Insulated Water Bottle',
      description:
        'Found a navy blue Hydro Flask water bottle left beside the bleachers at the Campus Recreation & Sports Center.',
      location: 'sports-center',
      occurredAt: hoursAgo(14),
      createdAt: hoursAgo(13.5),
      status: 'Verification Pending',
      reporterName: 'Rec Center Attendant',
      imageDataUrl: '/demo/bottle.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Yellow retro smiley face sticker near the bottom, small dent on bottom metal rim, black loop straw lid.',
      extracted: {
        category: 'Water Bottle',
        colour: 'Navy Blue',
        brand: 'Hydro Flask',
        uniqueMarks: ['32oz insulated bottle', 'Black straw lid'],
        summary: 'Navy blue 32oz Hydro Flask bottle found near the Sports Center bleachers.',
        hiddenDetails: [
          'Yellow retro smiley face sticker near base',
          'Small dent on bottom metal rim',
          'Black loop straw lid',
        ],
      },
    },
    {
      id: 'found-3',
      type: 'found',
      title: 'Apple AirPods in Orange Case',
      description:
        'Picked up wireless earbuds in a bright orange silicone case on a booth seat in the Student Union Food Court.',
      location: 'student-union',
      occurredAt: hoursAgo(22),
      createdAt: hoursAgo(21.5),
      status: 'Verified',
      reporterName: 'Alex Rivera',
      imageDataUrl: '/demo/earbuds.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Brass D-ring carabiner attached, faint initials SK etched inside lid, mismatched silicone ear tips (left medium, right small).',
      extracted: {
        category: 'Electronics',
        colour: 'Orange',
        brand: 'Apple',
        uniqueMarks: ['Bright orange silicone sleeve', 'Attached metal clip'],
        summary: 'Apple AirPods Pro in bright orange silicone case found at Student Union.',
        hiddenDetails: [
          'Brass D-ring carabiner attached',
          'Faint initials SK etched inside lid',
          'Mismatched ear tips: medium left, small right',
        ],
      },
      pickupLocation: 'Student Union Info Desk (Ground Floor)',
      pickupCode: 'LFD-4821-309',
    },
    {
      id: 'found-4',
      type: 'found',
      title: 'Brown Tortoiseshell Eyeglasses in Case',
      description:
        'Found a brown hard glasses case containing tortoiseshell Ray-Ban frames on a bench on North Quad Lawn.',
      location: 'north-quad',
      occurredAt: hoursAgo(40),
      createdAt: hoursAgo(39),
      status: 'Recovered',
      reporterName: 'Campus Grounds Crew',
      imageDataUrl: '/demo/glasses.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Brown Ray-Ban case with loose snap hinge, blue OptiCare cleaning cloth inside, prescription lenses.',
      extracted: {
        category: 'Eyewear',
        colour: 'Tortoiseshell Brown',
        brand: 'Ray-Ban',
        uniqueMarks: ['Brown hard case', 'Tortoiseshell frame'],
        summary: 'Tortoiseshell Ray-Ban glasses in a brown hard case found on North Quad.',
        hiddenDetails: [
          'Loose snap hinge on brown hard case',
          'Blue OptiCare microfiber cloth inside',
          'Prescription lenses with anti-glare tint',
        ],
      },
      pickupLocation: 'Campus Safety Kiosk (North Quad)',
      pickupCode: 'LFD-1190-814',
    },
    {
      id: 'found-5',
      type: 'found',
      title: 'Charcoal North Face Backpack',
      description:
        'Found a charcoal gray North Face Borealis backpack outside Lab 204 in the Science Complex. Zippered front pocket holds a silver graphing calculator.',
      location: 'science-complex',
      occurredAt: hoursAgo(12),
      createdAt: hoursAgo(11.5),
      status: 'Reported',
      reporterName: 'Dr. Priya Nair',
      imageDataUrl: '/demo/backpack.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Texas Instruments TI-84 Plus CE silver calculator in front pocket, green chemistry lab notebook inside main compartment.',
      extracted: {
        category: 'Bags',
        colour: 'Charcoal Gray',
        brand: 'The North Face',
        uniqueMarks: ['Borealis model', 'Front organizer pocket'],
        summary: 'Charcoal gray North Face backpack found outside Science Complex Lab 204.',
        hiddenDetails: [
          'TI-84 Plus CE graphing calculator in front pocket',
          'Green chemistry lab notebook inside',
        ],
      },
    },
    {
      id: 'found-6',
      type: 'found',
      title: 'Red Lanyard with Brass Keys',
      description:
        'Found a red campus lanyard holding three brass keys and a small silver bike U-lock key at West Parking Deck Level 2.',
      location: 'parking-deck',
      occurredAt: hoursAgo(8),
      createdAt: hoursAgo(7.5),
      status: 'Reported',
      reporterName: 'Parking Patrol',
      imageDataUrl: '/demo/keys.svg',
      imageMimeType: 'image/svg+xml',
      contentHash: '',
      hiddenNotes:
        'Key tag numbered 2B, Kryptonite bike key, small blue plastic bottle opener charm.',
      extracted: {
        category: 'Keys',
        colour: 'Red / Brass',
        brand: 'Unbranded',
        uniqueMarks: ['Red woven lanyard', 'Three brass keys plus bike key'],
        summary: 'Red campus lanyard with three brass keys and a bike lock key found at West Parking Deck.',
        hiddenDetails: [
          'Key tag numbered 2B',
          'Kryptonite bike U-lock key',
          'Small blue bottle opener charm',
        ],
      },
    },
  ];

  // Populate deterministic contentHash for each seeded item
  for (const item of items) {
    item.contentHash = computeExtractionContentHash({
      description: item.description,
      imageDataUrl: item.imageDataUrl,
      hiddenNotes: item.hiddenNotes,
    });
  }

  const byId = Object.fromEntries(items.map((i) => [i.id, i]));

  function buildSeedMatch(
    id: string,
    lostId: string,
    foundId: string,
    geminiScore: number,
    reason: string,
    status: MatchRecord['status'],
    ageHours: number
  ): MatchRecord {
    const lost = byId[lostId];
    const found = byId[foundId];
    const locationScore = calculateLocationScore(lost.location, found.location);
    const timeScore = calculateTimeScore(lost.occurredAt, found.occurredAt);
    const totalScore = computeCompositeMatchScore({ geminiScore, locationScore, timeScore });
    return {
      id,
      lostItemId: lostId,
      foundItemId: foundId,
      geminiScore,
      locationScore,
      timeScore,
      totalScore,
      reason,
      status,
      createdAt: hoursAgo(ageHours),
      updatedAt: hoursAgo(Math.max(0.5, ageHours - 0.5)),
    };
  }

  const matches: MatchRecord[] = [
    buildSeedMatch(
      'match-1',
      'lost-1',
      'found-1',
      94,
      'Both describe a 14-inch Space Gray Apple MacBook Pro with a lid sticker in Main Library.',
      'Matched',
      2.7
    ),
    buildSeedMatch(
      'match-2',
      'lost-2',
      'found-2',
      92,
      'Both describe a navy 32oz Hydro Flask bottle located in the Campus Recreation & Sports Center.',
      'Verification Pending',
      13.4
    ),
    buildSeedMatch(
      'match-3',
      'lost-3',
      'found-3',
      90,
      'Both match Apple AirPods Pro in a bright orange silicone case with a metal clip near the Student Union / Café.',
      'Verified',
      21.0
    ),
    buildSeedMatch(
      'match-4',
      'lost-4',
      'found-4',
      88,
      'Both match tortoiseshell Ray-Ban frames inside a dark brown hard case in the North Academic/Quad area.',
      'Recovered',
      38.5
    ),
  ];

  const verifications = [
    {
      id: 'ver-2',
      matchId: 'match-2',
      lostItemId: 'lost-2',
      foundItemId: 'found-2',
      questions: [
        {
          id: 'q-1',
          prompt: 'Is there a sticker on this bottle? If so, describe its design and placement.',
        },
        {
          id: 'q-2',
          prompt: 'Can you describe any visible wear, dents, or scratches on the bottle body?',
        },
        {
          id: 'q-3',
          prompt: 'What style and colour is the cap or lid attached to the bottle?',
        },
      ],
      expectedCriteria: [
        'Yellow smiley face sticker near the bottom',
        'Small dent on the bottom metal rim',
        'Black loop straw lid',
      ],
      createdAt: hoursAgo(13),
    },
    {
      id: 'ver-3',
      matchId: 'match-3',
      lostItemId: 'lost-3',
      foundItemId: 'found-3',
      questions: [
        {
          id: 'q-1',
          prompt: 'What type and colour of clip or carabiner is attached to the orange case?',
        },
        {
          id: 'q-2',
          prompt: 'Are any initials or markings etched inside the charging case lid?',
        },
        {
          id: 'q-3',
          prompt: 'Are the silicone ear tips the same size on both earbuds?',
        },
      ],
      expectedCriteria: [
        'Brass D-ring carabiner',
        'Initials SK etched inside lid',
        'Mismatched tips: medium left, small right',
      ],
      claimantAnswers: [
        { questionId: 'q-1', answer: 'It has a brass D-ring carabiner clip.' },
        { questionId: 'q-2', answer: 'Yes, my initials SK are scratched faintly inside the lid.' },
        { questionId: 'q-3', answer: 'Left is medium and right is small.' },
      ],
      verified: true,
      confidence: 96,
      judgementReason:
        'Claimant accurately identified the brass D-ring carabiner, etched initials SK, and asymmetric ear tip sizes.',
      pickupDetails: {
        desk: 'Student Union Info Desk (Ground Floor)',
        hours: 'Mon–Fri 08:00–19:00, Sat 10:00–15:00',
        code: 'LFD-4821-309',
        instructions:
          'Present your campus photo ID and pickup code at the desk to collect your item.',
      },
      createdAt: hoursAgo(20.5),
      completedAt: hoursAgo(20),
    },
  ];

  const notifications = [
    {
      id: 'notif-1',
      type: 'match' as const,
      title: `Potential Match Found (${matches[0].totalScore}% confidence)`,
      message:
        '"Space Gray MacBook Pro 14\\"" matches "Apple MacBook Pro 14\\" (Space Gray)" at Main Library. Ready for ownership verification.',
      itemId: 'lost-1',
      matchId: 'match-1',
      read: false,
      createdAt: hoursAgo(2.7),
    },
    {
      id: 'notif-2',
      type: 'verification' as const,
      title: 'Verification Questions Ready: Navy Hydro Flask',
      message:
        '3 ownership verification questions are waiting for Jordan Patel to confirm the Navy 32oz Insulated Water Bottle.',
      itemId: 'lost-2',
      matchId: 'match-2',
      read: false,
      createdAt: hoursAgo(13),
    },
    {
      id: 'notif-3',
      type: 'pickup' as const,
      title: 'Pickup Ready: LFD-4821-309',
      message:
        'Ownership verified (96%) for AirPods Pro in Orange Case! Collect at Student Union Info Desk (Ground Floor).',
      itemId: 'lost-3',
      matchId: 'match-3',
      read: false,
      createdAt: hoursAgo(20),
    },
  ];

  const logs = [
    {
      id: 'log-seed-1',
      timestamp: hoursAgo(2.8),
      agent: 'Extraction Agent' as const,
      action: 'extract_attributes',
      status: 'success' as const,
      model: 'gemini-2.5-flash',
      latencyMs: 640,
      itemId: 'found-1',
      summary:
        'Extracted Electronics (Space Gray, Apple) with 4 hidden verification clues from Main Library MacBook report.',
    },
    {
      id: 'log-seed-2',
      timestamp: hoursAgo(2.7),
      agent: 'Matching Agent' as const,
      action: 'score_opposite_items',
      status: 'success' as const,
      model: 'gemini-2.5-flash',
      latencyMs: 710,
      itemId: 'found-1',
      matchId: 'match-1',
      summary: `Scored found-1 against active lost items; matched lost-1 at ${matches[0].totalScore}% confidence (> 60 threshold).`,
    },
    {
      id: 'log-seed-3',
      timestamp: hoursAgo(2.7),
      agent: 'Notification Agent' as const,
      action: 'notify_match',
      status: 'success' as const,
      model: 'in-app-dispatcher',
      latencyMs: 2,
      itemId: 'lost-1',
      matchId: 'match-1',
      summary: 'Dispatched match notification to Maya Chen for Space Gray MacBook Pro 14".',
    },
    {
      id: 'log-seed-4',
      timestamp: hoursAgo(13),
      agent: 'Verification Agent' as const,
      action: 'generate_questions',
      status: 'success' as const,
      model: 'gemini-2.5-flash',
      latencyMs: 580,
      itemId: 'found-2',
      matchId: 'match-2',
      summary:
        'Generated 3 non-leading ownership questions from hidden details of Navy 32oz Insulated Water Bottle.',
    },
    {
      id: 'log-seed-5',
      timestamp: hoursAgo(20),
      agent: 'Verification Agent' as const,
      action: 'judge_answers',
      status: 'success' as const,
      model: 'gemini-2.5-flash',
      latencyMs: 620,
      itemId: 'found-3',
      matchId: 'match-3',
      summary:
        'Verified AirPods Pro claimant answers with 96% confidence and issued pickup code LFD-4821-309.',
    },
  ];

  return { items, matches, notifications, logs, verifications };
}
