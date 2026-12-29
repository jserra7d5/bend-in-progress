import type { Category } from '../../shared/types.ts'

export interface CategoryInfo {
  label: string
  hint: string
  color: string
  /** 24×24 filled glyph, used both in the panel and drawn onto map pins. */
  glyph: string
}

export const CATEGORY: Record<Category, CategoryInfo> = {
  development: {
    label: 'Building & development', hint: 'Planning applications and major construction', color: '#b9480e',
    glyph: 'M5 21V5l8-3v5l6 2v12h-5v-4h-3v4zM8 8v2h2V8zm0 4v2h2v-2zm7 0v2h2v-2z',
  },
  transportation: {
    label: 'Streets & transportation', hint: 'Roads, bridges, bikeways and highways', color: '#1f5fae',
    glyph: 'M8.5 3h2.6v4h1.8V3h2.6L20 21h-6.8v-4h-2.4v4H4zm2.5 6.5-.2 4h2.4l-.2-4z',
  },
  parks: {
    label: 'Parks & trails', hint: 'Bend Park & Recreation District', color: '#2b7a3d',
    glyph: 'M12 2 6.5 9H9l-4 5h3l-4 5h6.7v3h2.6v-3H20l-4-5h3l-4-5h2.500z',
  },
  schools: {
    label: 'Schools', hint: 'Construction on school and college land', color: '#7b3aa4',
    glyph: 'M12 4 1.500 9 12 14l8-3.800V16h2V9zM5.500 13v4c1.600 1.900 4 3 6.500 3s4.900-1.100 6.500-3v-4L12 16z',
  },
  plans: {
    label: 'Master plans', hint: 'Whole neighborhoods: homes, acres, parks and more', color: '#5a31f4',
    glyph: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  },
  closures: {
    label: 'Road closures', hint: 'In effect or coming up', color: '#b3142b',
    glyph: 'M3 6h18v8h-2.500v6h-2.500v-6H8v6H5.500v-6H3zm3.200 2L4.800 12h2.900l1.400-4zm5.800 0-1.400 4h2.900l1.400-4zm5.800 0-1.400 4h2.900l1-3V8z',
  },
  utilities: {
    label: 'Water, sewer & city facilities', hint: 'Pipes, pump stations and long-range plans', color: '#0b7780',
    glyph: 'M12 2.500S5 10.500 5 15a7 7 0 0 0 14 0c0-4.500-7-12.500-7-12.500z',
  },
  permits: {
    label: 'Smaller permits', hint: 'New homes, ADUs, remodels, signs and paperwork', color: '#85683a',
    glyph: 'M12 3 2.500 11.500H5V21h5v-6h4v6h5v-9.500h2.500z',
  },
  cameras: {
    label: 'Live road cameras', hint: 'ODOT TripCheck', color: '#46525c',
    glyph: 'M3 7h12v10H3zm13.500 3.500L21 7.500v9l-4.500-3z',
  },
}

export const PRIMARY: Category[] = ['development', 'transportation', 'parks', 'schools', 'plans']
export const EXTRA: Category[] = ['closures', 'utilities', 'permits', 'cameras']
