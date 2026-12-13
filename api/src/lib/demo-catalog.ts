/**
 * The demo catalog, in English with its French translation next to each text.
 * Read by the catalog, translation and sale price scripts of
 * src/migration-scripts.
 *
 * The demo seed is for local demos only. Never run it against a production
 * database.
 *
 * Images are in seed/images, credited in seed/images/CREDITS.md. Prices are in
 * major units (25 is $25.00).
 */

export interface Text {
  en: string
  fr: string
}

export interface DemoCategory {
  handle: string
  name: Text
  description: Text
  /** Banner images, stored as `image` and `portrait_image` in the metadata */
  images?: { image: string, portrait_image: string }
}

export interface DemoCollection {
  handle: string
  title: Text
  images: { image: string, portrait_image: string }
}

export interface DemoOption {
  title: Text
  values: { value: string, fr?: string }[]
}

export interface DemoProduct {
  handle: string
  title: Text
  subtitle: Text
  description: Text
  material: Text
  department: string
  types: string[]
  collection: string
  tags: string[]
  /** Option title, then the values this product offers, in order */
  options: Record<string, string[]>
  /** Product images, the first is the thumbnail */
  images: string[]
  /** Images of the variants that have a given option value, like `{ White: [...] }` */
  variantImages?: Record<string, string[]>
  prices: { usd: number, eur: number, gbp: number }
  /** Sale prices from the sale price list, below `prices` */
  sale?: { usd: number, eur: number, gbp: number }
  /** Stock per variant; every variant gets `default` unless listed by title, like `XL / Grey` */
  stock: { default: number } & Record<string, number>
  weight: number
}

/** Departments, linked from the main menu, in menu order */
export const DEPARTMENTS: DemoCategory[] = [
  {
    handle: 'men',
    name: { en: 'Men', fr: 'Homme' },
    description: {
      en: 'T-shirts, hoodies and outerwear cut for everyday wear.',
      fr: 'T-shirts, sweats et vestes taillés pour tous les jours.'
    },
    images: { image: 'banner-men-landscape.jpg', portrait_image: 'banner-men-portrait.jpg' }
  },
  {
    handle: 'women',
    name: { en: 'Women', fr: 'Femme' },
    description: {
      en: 'Dresses, denim, knitwear and coats in natural fabrics.',
      fr: 'Robes, denim, mailles et manteaux en matières naturelles.'
    },
    images: { image: 'banner-women-landscape.jpg', portrait_image: 'banner-women-portrait.jpg' }
  },
  {
    handle: 'unisex',
    name: { en: 'Unisex', fr: 'Unisexe' },
    description: {
      en: 'Shirts, sneakers, bags and accessories for everyone.',
      fr: 'Chemises, baskets, sacs et accessoires pour tous.'
    },
    images: { image: 'banner-unisex-landscape.jpg', portrait_image: 'banner-unisex-portrait.jpg' }
  }
]

/** Types, which cross the departments */
export const TYPES: DemoCategory[] = [
  {
    handle: 'tops',
    name: { en: 'Tops', fr: 'Hauts' },
    description: { en: 'T-shirts, shirts, sweaters and hoodies.', fr: 'T-shirts, chemises, pulls et sweats.' }
  },
  {
    handle: 'bottoms',
    name: { en: 'Bottoms', fr: 'Bas' },
    description: { en: 'Jeans and trousers.', fr: 'Jeans et pantalons.' }
  },
  {
    handle: 'dresses',
    name: { en: 'Dresses', fr: 'Robes' },
    description: { en: 'Dresses for every season.', fr: 'Des robes pour toutes les saisons.' }
  },
  {
    handle: 'outerwear',
    name: { en: 'Outerwear', fr: 'Vestes et manteaux' },
    description: { en: 'Jackets, coats and layers.', fr: 'Vestes, manteaux et pièces à superposer.' }
  },
  {
    handle: 'shoes',
    name: { en: 'Shoes', fr: 'Chaussures' },
    description: { en: 'Sneakers and boots.', fr: 'Baskets et bottines.' }
  },
  {
    handle: 'accessories',
    name: { en: 'Accessories', fr: 'Accessoires' },
    description: { en: 'Bags, beanies and sunglasses.', fr: 'Sacs, bonnets et lunettes de soleil.' }
  }
]

export const COLLECTIONS: DemoCollection[] = [
  {
    handle: 'featured',
    title: { en: 'Featured', fr: 'À la une' },
    images: { image: 'banner-featured-landscape.jpg', portrait_image: 'banner-featured-portrait.jpg' }
  },
  {
    handle: 'new-arrivals',
    title: { en: 'New Arrivals', fr: 'Nouveautés' },
    images: { image: 'banner-new-arrivals-landscape.jpg', portrait_image: 'banner-new-arrivals-portrait.jpg' }
  },
  {
    handle: 'essentials',
    title: { en: 'Essentials', fr: 'Essentiels' },
    images: { image: 'banner-essentials-landscape.jpg', portrait_image: 'banner-essentials-portrait.jpg' }
  }
]

export const TAGS: Text[] = [
  { en: 'Organic cotton', fr: 'Coton biologique' },
  { en: 'Recycled materials', fr: 'Matières recyclées' },
  { en: 'Water resistant', fr: 'Déperlant' },
  { en: 'Handmade', fr: 'Fait main' },
  { en: 'Limited edition', fr: 'Édition limitée' }
]

/** Options shared by every product that uses them */
export const OPTIONS: DemoOption[] = [
  {
    title: { en: 'Size', fr: 'Taille' },
    values: [{ value: 'XS' }, { value: 'S' }, { value: 'M' }, { value: 'L' }, { value: 'XL' }, { value: 'One size', fr: 'Taille unique' }]
  },
  {
    title: { en: 'Shoe size', fr: 'Pointure' },
    values: ['37', '38', '39', '40', '41', '42', '43', '44'].map(value => ({ value }))
  },
  {
    title: { en: 'Waist', fr: 'Tour de taille' },
    values: ['28', '30', '32', '34', '36'].map(value => ({ value }))
  },
  {
    title: { en: 'Color', fr: 'Couleur' },
    values: [
      { value: 'White', fr: 'Blanc' },
      { value: 'Grey', fr: 'Gris' },
      { value: 'Black', fr: 'Noir' },
      { value: 'Blue', fr: 'Bleu' },
      { value: 'Navy', fr: 'Marine' },
      { value: 'Beige', fr: 'Beige' },
      { value: 'Brown', fr: 'Marron' },
      { value: 'Pink', fr: 'Rose' },
      { value: 'Tortoise', fr: 'Écaille' }
    ]
  }
]

export const PRODUCTS: DemoProduct[] = [
  {
    handle: 'classic-tee',
    title: { en: 'Classic Tee', fr: 'T-shirt classique' },
    subtitle: { en: 'Organic cotton jersey', fr: 'Jersey de coton biologique' },
    description: {
      en: 'A straight-cut T-shirt in soft, mid-weight jersey. Ribbed crew neck, double-stitched hems and a shape that keeps after many washes.',
      fr: 'Un T-shirt coupe droite en jersey doux de grammage moyen. Col rond côtelé, ourlets à double surpiqûre et une tenue qui résiste aux lavages.'
    },
    material: { en: '100% organic cotton', fr: '100 % coton biologique' },
    department: 'men',
    types: ['tops'],
    collection: 'essentials',
    tags: ['Organic cotton'],
    options: { Size: ['S', 'M', 'L', 'XL'] },
    images: ['classic-tee-1.jpg', 'classic-tee-2.jpg'],
    prices: { usd: 25, eur: 23, gbp: 20 },
    stock: { default: 80 },
    weight: 200
  },
  {
    handle: 'everyday-hoodie',
    title: { en: 'Everyday Hoodie', fr: 'Sweat à capuche quotidien' },
    subtitle: { en: 'Brushed fleece', fr: 'Molleton gratté' },
    description: {
      en: 'A relaxed hoodie in brushed fleece with a lined hood, a kangaroo pocket and ribbed cuffs. Warm enough on its own, light enough under a coat.',
      fr: 'Un sweat à capuche ample en molleton gratté, capuche doublée, poche kangourou et poignets côtelés. Assez chaud seul, assez léger sous un manteau.'
    },
    material: { en: '80% organic cotton, 20% recycled polyester', fr: '80 % coton biologique, 20 % polyester recyclé' },
    department: 'men',
    types: ['tops', 'outerwear'],
    collection: 'featured',
    tags: ['Organic cotton', 'Recycled materials'],
    options: { Size: ['S', 'M', 'L', 'XL'], Color: ['Black', 'Grey'] },
    images: ['everyday-hoodie-black.jpg', 'everyday-hoodie-grey.jpg'],
    variantImages: { Black: ['everyday-hoodie-black.jpg'], Grey: ['everyday-hoodie-grey.jpg'] },
    prices: { usd: 65, eur: 60, gbp: 52 },
    sale: { usd: 49, eur: 45, gbp: 39 },
    // One sold-out variant
    stock: { 'default': 40, 'XL / Grey': 0 },
    weight: 550
  },
  {
    handle: 'hooded-parka',
    title: { en: 'Hooded Parka', fr: 'Parka à capuche' },
    subtitle: { en: 'Padded and water resistant', fr: 'Matelassée et déperlante' },
    description: {
      en: 'A mid-length parka with a padded lining, a deep hood and a two-way zip under a storm flap. Made for cold mornings by the water.',
      fr: 'Une parka mi-longue à doublure matelassée, grande capuche et zip double sens sous une patte de protection. Faite pour les matins froids au bord de l’eau.'
    },
    material: { en: 'Recycled polyester shell, recycled padding', fr: 'Extérieur en polyester recyclé, garnissage recyclé' },
    department: 'men',
    types: ['outerwear'],
    collection: 'featured',
    tags: ['Recycled materials', 'Water resistant'],
    options: { Size: ['S', 'M', 'L', 'XL'], Color: ['Brown'] },
    images: ['hooded-parka-1.jpg'],
    prices: { usd: 180, eur: 165, gbp: 145 },
    stock: { default: 12 },
    weight: 1400
  },
  {
    handle: 'denim-jacket',
    title: { en: 'Denim Jacket', fr: 'Veste en jean' },
    subtitle: { en: 'Rigid denim, classic fit', fr: 'Denim brut, coupe classique' },
    description: {
      en: 'The classic trucker jacket in rigid denim that softens with wear. Button chest pockets, adjustable waist tabs and copper buttons.',
      fr: 'La veste camionneur classique en denim brut qui s’assouplit avec le temps. Poches poitrine boutonnées, pattes de serrage à la taille et boutons en cuivre.'
    },
    material: { en: '100% cotton denim', fr: 'Denim 100 % coton' },
    department: 'women',
    types: ['outerwear'],
    collection: 'featured',
    tags: [],
    options: { Size: ['XS', 'S', 'M', 'L'] },
    images: ['denim-jacket-1.jpg', 'denim-jacket-2.jpg'],
    prices: { usd: 98, eur: 90, gbp: 78 },
    stock: { default: 20 },
    weight: 900
  },
  {
    handle: 'slim-jeans',
    title: { en: 'Slim Jeans', fr: 'Jean slim' },
    subtitle: { en: 'Stretch denim', fr: 'Denim stretch' },
    description: {
      en: 'Slim jeans with a mid rise and a tapered leg, in denim with a little stretch for comfort. Five pockets and a button fly.',
      fr: 'Un jean slim taille mi-haute à jambe fuselée, en denim légèrement stretch pour le confort. Cinq poches et braguette boutonnée.'
    },
    material: { en: '98% cotton, 2% elastane', fr: '98 % coton, 2 % élasthanne' },
    department: 'women',
    types: ['bottoms'],
    collection: 'essentials',
    tags: [],
    options: { Waist: ['28', '30', '32', '34'] },
    images: ['slim-jeans-1.jpg', 'slim-jeans-2.jpg'],
    prices: { usd: 79, eur: 72, gbp: 62 },
    sale: { usd: 59, eur: 54, gbp: 47 },
    stock: { default: 30 },
    weight: 700
  },
  {
    handle: 'summer-dress',
    title: { en: 'Summer Dress', fr: 'Robe d’été' },
    subtitle: { en: 'Light and airy', fr: 'Légère et fluide' },
    description: {
      en: 'A light dress that falls loosely from the shoulders, with a gathered waist and side pockets. Made for warm days and long evenings.',
      fr: 'Une robe légère qui tombe librement des épaules, avec une taille froncée et des poches latérales. Faite pour les journées chaudes et les longues soirées.'
    },
    material: { en: '100% viscose', fr: '100 % viscose' },
    department: 'women',
    types: ['dresses'],
    collection: 'featured',
    tags: ['Limited edition'],
    options: { Size: ['XS', 'S', 'M', 'L'], Color: ['Navy', 'White'] },
    images: ['summer-dress-navy.jpg', 'summer-dress-white.jpg'],
    variantImages: { Navy: ['summer-dress-navy.jpg'], White: ['summer-dress-white.jpg'] },
    prices: { usd: 69, eur: 64, gbp: 55 },
    sale: { usd: 52, eur: 48, gbp: 41 },
    stock: { default: 18 },
    weight: 250
  },
  {
    handle: 'knit-sweater',
    title: { en: 'Knit Sweater', fr: 'Pull en maille' },
    subtitle: { en: 'Soft wool knit', fr: 'Maille de laine douce' },
    description: {
      en: 'A cosy sweater in a soft wool knit, with dropped shoulders and ribbed edges. Warm without being heavy.',
      fr: 'Un pull douillet en maille de laine douce, épaules tombantes et finitions côtelées. Chaud sans être lourd.'
    },
    material: { en: '70% wool, 30% recycled polyamide', fr: '70 % laine, 30 % polyamide recyclé' },
    department: 'women',
    types: ['tops'],
    collection: 'new-arrivals',
    tags: ['Recycled materials'],
    options: { Size: ['XS', 'S', 'M', 'L'], Color: ['Beige'] },
    images: ['knit-sweater-1.jpg', 'knit-sweater-2.jpg'],
    prices: { usd: 85, eur: 78, gbp: 68 },
    stock: { default: 22 },
    weight: 600
  },
  {
    handle: 'trench-coat',
    title: { en: 'Trench Coat', fr: 'Trench' },
    subtitle: { en: 'Belted cotton gabardine', fr: 'Gabardine de coton ceinturée' },
    description: {
      en: 'A long trench coat in cotton gabardine, with a belted waist, buckled cuffs and a storm flap. Light enough for spring, sharp enough for the office.',
      fr: 'Un long trench en gabardine de coton, taille ceinturée, poignets à boucle et rabat tempête. Assez léger pour le printemps, assez net pour le bureau.'
    },
    material: { en: '100% cotton gabardine', fr: 'Gabardine 100 % coton' },
    department: 'women',
    types: ['outerwear'],
    collection: 'new-arrivals',
    tags: ['Limited edition'],
    options: { Size: ['XS', 'S', 'M', 'L'], Color: ['Pink'] },
    images: ['trench-coat-1.jpg'],
    prices: { usd: 220, eur: 200, gbp: 175 },
    stock: { default: 8 },
    weight: 1100
  },
  {
    handle: 'leather-boots',
    title: { en: 'Leather Boots', fr: 'Bottines en cuir' },
    subtitle: { en: 'Full-grain leather', fr: 'Cuir pleine fleur' },
    description: {
      en: 'Ankle boots in full-grain leather on a grippy rubber sole. Lined in leather and easy to resole.',
      fr: 'Des bottines en cuir pleine fleur sur une semelle en caoutchouc adhérente. Doublure en cuir, ressemelage facile.'
    },
    material: { en: 'Full-grain leather, rubber sole', fr: 'Cuir pleine fleur, semelle en caoutchouc' },
    department: 'women',
    types: ['shoes'],
    collection: 'new-arrivals',
    tags: ['Handmade'],
    options: { 'Shoe size': ['37', '38', '39', '40', '41'], 'Color': ['Black', 'Brown'] },
    images: ['leather-boots-black.jpg', 'leather-boots-brown.jpg'],
    variantImages: { Black: ['leather-boots-black.jpg'], Brown: ['leather-boots-brown.jpg'] },
    prices: { usd: 160, eur: 150, gbp: 130 },
    stock: { default: 10 },
    weight: 1200
  },
  {
    handle: 'oxford-shirt',
    title: { en: 'Oxford Shirt', fr: 'Chemise Oxford' },
    subtitle: { en: 'Button-down collar', fr: 'Col boutonné' },
    description: {
      en: 'A button-down shirt in soft Oxford cotton, with a chest pocket and a curved hem that works tucked in or worn loose.',
      fr: 'Une chemise à col boutonné en coton Oxford doux, avec une poche poitrine et un bas arrondi à porter rentré ou par-dessus.'
    },
    material: { en: '100% cotton Oxford', fr: 'Oxford 100 % coton' },
    department: 'unisex',
    types: ['tops'],
    collection: 'new-arrivals',
    tags: [],
    options: { Size: ['XS', 'S', 'M', 'L', 'XL'], Color: ['White', 'Blue'] },
    images: ['oxford-shirt-white.jpg', 'oxford-shirt-blue.jpg'],
    variantImages: { White: ['oxford-shirt-white.jpg'], Blue: ['oxford-shirt-blue.jpg'] },
    prices: { usd: 59, eur: 55, gbp: 48 },
    stock: { default: 25 },
    weight: 300
  },
  {
    handle: 'canvas-sneakers',
    title: { en: 'Canvas Sneakers', fr: 'Baskets en toile' },
    subtitle: { en: 'Low-top, vulcanised sole', fr: 'Tige basse, semelle vulcanisée' },
    description: {
      en: 'Low-top sneakers on a vulcanised rubber sole, with a cushioned insole and flat cotton laces.',
      fr: 'Des baskets basses sur une semelle en caoutchouc vulcanisé, avec une semelle intérieure amortissante et des lacets plats en coton.'
    },
    material: { en: 'Cotton canvas upper, natural rubber sole', fr: 'Tige en toile de coton, semelle en caoutchouc naturel' },
    department: 'unisex',
    types: ['shoes'],
    collection: 'featured',
    tags: ['Organic cotton'],
    options: { 'Shoe size': ['38', '39', '40', '41', '42', '43', '44'], 'Color': ['White', 'Black'] },
    images: ['canvas-sneakers-white.jpg', 'canvas-sneakers-black.jpg'],
    variantImages: { White: ['canvas-sneakers-white.jpg'], Black: ['canvas-sneakers-black.jpg'] },
    prices: { usd: 80, eur: 75, gbp: 65 },
    stock: { default: 15 },
    weight: 800
  },
  {
    handle: 'wool-beanie',
    title: { en: 'Wool Beanie', fr: 'Bonnet en laine' },
    subtitle: { en: 'Chunky knit', fr: 'Grosse maille' },
    description: {
      en: 'A chunky beanie in soft wool with a deep turn-up. One size, warm and never itchy.',
      fr: 'Un bonnet en grosse maille de laine douce avec un large revers. Taille unique, chaud et jamais irritant.'
    },
    material: { en: '100% merino wool', fr: '100 % laine mérinos' },
    department: 'unisex',
    types: ['accessories'],
    collection: 'essentials',
    tags: ['Handmade'],
    options: { Size: ['One size'], Color: ['Grey', 'Beige'] },
    images: ['wool-beanie-grey.jpg', 'wool-beanie-beige.jpg'],
    variantImages: { Grey: ['wool-beanie-grey.jpg'], Beige: ['wool-beanie-beige.jpg'] },
    prices: { usd: 24, eur: 22, gbp: 19 },
    sale: { usd: 18, eur: 16, gbp: 14 },
    stock: { default: 50 },
    weight: 100
  },
  {
    handle: 'striped-shoulder-bag',
    title: { en: 'Striped Shoulder Bag', fr: 'Sac besace rayé' },
    subtitle: { en: 'Woven canvas', fr: 'Toile tissée' },
    description: {
      en: 'A roomy shoulder bag in blue and white striped canvas, with sturdy straps and an inside pocket. Carries a book, a towel and the rest of the day.',
      fr: 'Un sac besace spacieux en toile rayée bleu et blanc, avec des anses solides et une poche intérieure. Pour un livre, une serviette et le reste de la journée.'
    },
    material: { en: '100% cotton canvas', fr: 'Toile 100 % coton' },
    department: 'unisex',
    types: ['accessories'],
    collection: 'essentials',
    tags: ['Organic cotton'],
    options: { Size: ['One size'], Color: ['Blue'] },
    images: ['striped-shoulder-bag-1.jpg'],
    prices: { usd: 39, eur: 36, gbp: 31 },
    stock: { default: 60 },
    weight: 400
  },
  {
    handle: 'canvas-backpack',
    title: { en: 'Canvas Backpack', fr: 'Sac à dos en toile' },
    subtitle: { en: 'Waxed canvas, leather straps', fr: 'Toile cirée, sangles en cuir' },
    description: {
      en: 'A rucksack in water-resistant waxed canvas with leather straps and buckles, a drawstring top and two front pockets.',
      fr: 'Un sac à dos en toile cirée déperlante avec sangles et boucles en cuir, une fermeture à cordon et deux poches frontales.'
    },
    material: { en: 'Waxed cotton canvas, leather', fr: 'Toile de coton cirée, cuir' },
    department: 'unisex',
    types: ['accessories'],
    collection: 'new-arrivals',
    tags: ['Handmade', 'Water resistant'],
    options: { Size: ['One size'], Color: ['Brown'] },
    images: ['canvas-backpack-1.jpg'],
    prices: { usd: 95, eur: 88, gbp: 76 },
    // Sold out in every variant
    stock: { default: 0 },
    weight: 1100
  },
  {
    handle: 'round-sunglasses',
    title: { en: 'Round Sunglasses', fr: 'Lunettes de soleil rondes' },
    subtitle: { en: 'UV400 lenses', fr: 'Verres UV400' },
    description: {
      en: 'Round sunglasses with a light metal frame and mirrored UV400 lenses. Comes with a cotton pouch.',
      fr: 'Des lunettes de soleil rondes avec une monture légère en métal et des verres miroir UV400. Livrées avec une pochette en coton.'
    },
    material: { en: 'Metal frame, polycarbonate lenses', fr: 'Monture en métal, verres en polycarbonate' },
    department: 'unisex',
    types: ['accessories'],
    collection: 'featured',
    tags: [],
    options: { Color: ['Black', 'Tortoise'] },
    images: ['round-sunglasses-1.jpg'],
    prices: { usd: 45, eur: 42, gbp: 36 },
    stock: { default: 35 },
    weight: 50
  }
]
