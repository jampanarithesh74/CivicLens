import { CategoryMeta, IssueCategory } from '../types/civic';

export const HERO_CITY_IMAGE = '/src/assets/images/hero_civic_city_1798563929508.jpg';

// Sensible fallback center when browser geolocation is denied or unavailable.
export const DEFAULT_MAP_CENTER: [number, number] = [12.9716, 77.5946];

export const CATEGORY_IMAGES: Record<IssueCategory, string> = {
  [IssueCategory.POTHOLE]: '/src/assets/images/issue_pothole_1798563929863.jpg',
  [IssueCategory.GARBAGE]: '/src/assets/images/issue_garbage_1798563930272.jpg',
  [IssueCategory.STREETLIGHT]: '/src/assets/images/issue_streetlight_1798563928666.jpg',
  [IssueCategory.DRAINAGE]: '/src/assets/images/issue_drainage_1798563930287.jpg',
  [IssueCategory.WATER_LEAK]: '/src/assets/images/issue_water_leak_1798563930329.jpg',
};

export const CATEGORY_CATALOG: CategoryMeta[] = [
  {
    category: IssueCategory.POTHOLE,
    shortLabel: 'Roads & Potholes',
    description:
      'Deep asphalt breaks, sunken lane patches, and cracked curb edges creating traffic hazards.',
    department: 'Public Works & Roads',
    imageUrl: CATEGORY_IMAGES[IssueCategory.POTHOLE],
  },
  {
    category: IssueCategory.GARBAGE,
    shortLabel: 'Garbage Overflow',
    description:
      'Full public waste bins, missed collection points, and illegal roadside dumping sites.',
    department: 'Sanitation & Waste',
    imageUrl: CATEGORY_IMAGES[IssueCategory.GARBAGE],
  },
  {
    category: IssueCategory.STREETLIGHT,
    shortLabel: 'Damaged Streetlights',
    description:
      'Out-of-service lamps, broken glass fixtures, exposed wiring, or leaning lighting poles.',
    department: 'Urban Electrical',
    imageUrl: CATEGORY_IMAGES[IssueCategory.STREETLIGHT],
  },
  {
    category: IssueCategory.DRAINAGE,
    shortLabel: 'Drainage Issues',
    description:
      'Blocked storm grates, stagnant rainwater pooling, and silt-filled street culverts.',
    department: 'Stormwater Management',
    imageUrl: CATEGORY_IMAGES[IssueCategory.DRAINAGE],
  },
  {
    category: IssueCategory.WATER_LEAK,
    shortLabel: 'Water Leakage',
    description:
      'Seeping curb joints, cracked supply pipes, and continuous street-level main leaks.',
    department: 'Municipal Water Utility',
    imageUrl: CATEGORY_IMAGES[IssueCategory.WATER_LEAK],
  },
];
