// SEO: dados da loja usados em metadados, JSON-LD (Google), sitemap e robots.
// Mantenha estes dados IGUAIS aos do Perfil da Empresa no Google (NAP:
// nome, endereço, telefone) — a consistência ajuda no ranking local.

export const SITE_URL = (
    process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
).replace(/\/$/, '');

export const STORE = {
    name: 'Paulo Construções',
    legalName: 'Paulo Construções',
    cnpj: '05.075.674/0001-79',
    phoneDisplay: '(81) 99258-8252',
    phone: '+55-81-99258-8252',
    whatsapp: 'https://wa.me/5581992588252',
    email: 'pauloconstrucoes3@gmail.com',
    street: 'Praça Prof. José Mendes, 54',
    city: 'Timbaúba',
    region: 'PE',
    country: 'BR',
    // Coordenadas aproximadas do centro de Timbaúba - PE. Se possível,
    // troque pelas coordenadas exatas da loja (Google Maps > clique direito).
    geo: { latitude: -7.5052, longitude: -35.3183 },
    logo: '/images/logo.png',
    image: '/images/web_thumb.jpg',
} as const;

export const SITE_TITLE =
    'Paulo Construções | Materiais de Construção em Timbaúba - PE';

export const SITE_DESCRIPTION =
    'Loja de materiais de construção em Timbaúba - PE. Ferramentas, tintas, material elétrico, hidráulico e acabamento com os melhores preços. Compre online ou visite a Paulo Construções.';

export const SITE_KEYWORDS = [
    'Paulo Construções',
    'material de construção Timbaúba',
    'loja de construção Timbaúba',
    'materiais de construção Timbaúba PE',
    'depósito de construção Timbaúba',
    'ferramentas Timbaúba',
    'tintas Timbaúba',
    'material elétrico Timbaúba',
    'material hidráulico Timbaúba',
    'loja de construção Pernambuco',
    'material de construção Zona da Mata PE',
];

export const absoluteUrl = (path: string) =>
    `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;

/** Dados estruturados da loja física + site (aparece no Google/Maps). */
export function storeJsonLd() {
    return {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'HardwareStore',
                '@id': `${SITE_URL}/#loja`,
                name: STORE.name,
                legalName: STORE.legalName,
                taxID: STORE.cnpj,
                url: SITE_URL,
                logo: absoluteUrl(STORE.logo),
                image: absoluteUrl(STORE.image),
                description: SITE_DESCRIPTION,
                telephone: STORE.phone,
                email: STORE.email,
                priceRange: '$$',
                currenciesAccepted: 'BRL',
                paymentAccepted:
                    'Dinheiro, Pix, Cartão de crédito, Cartão de débito',
                address: {
                    '@type': 'PostalAddress',
                    streetAddress: STORE.street,
                    addressLocality: STORE.city,
                    addressRegion: STORE.region,
                    addressCountry: STORE.country,
                },
                geo: {
                    '@type': 'GeoCoordinates',
                    latitude: STORE.geo.latitude,
                    longitude: STORE.geo.longitude,
                },
                areaServed: {
                    '@type': 'City',
                    name: 'Timbaúba',
                    containedInPlace: {
                        '@type': 'State',
                        name: 'Pernambuco',
                    },
                },
                hasMap: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${STORE.street}, ${STORE.city} - ${STORE.region}`)}`,
                sameAs: [STORE.whatsapp],
            },
            {
                '@type': 'WebSite',
                '@id': `${SITE_URL}/#site`,
                url: SITE_URL,
                name: STORE.name,
                inLanguage: 'pt-BR',
                publisher: { '@id': `${SITE_URL}/#loja` },
                potentialAction: {
                    '@type': 'SearchAction',
                    target: {
                        '@type': 'EntryPoint',
                        urlTemplate: `${SITE_URL}/search?query={search_term_string}`,
                    },
                    'query-input': 'required name=search_term_string',
                },
            },
        ],
    };
}

/** Serializa JSON-LD com segurança para <script> (evita quebrar com "</"). */
export function jsonLdString(data: unknown) {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
