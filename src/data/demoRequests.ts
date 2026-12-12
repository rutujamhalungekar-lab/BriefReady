export interface DemoRequestPreset {
  id: string;
  label: string;
  name: string;
  category: string;
  contextNotes: string;
  requestText: string;
  highlights: string;
}

export const DEMO_REQUESTS: DemoRequestPreset[] = [
  {
    id: 'demo-fashionhub',
    label: 'FashionHub · E-Commerce Platform',
    name: 'FashionHub Online Boutique',
    category: 'E-Commerce / Fashion',
    contextNotes: 'Client inquiry for fashion boutique platform with credit card payments and social feed.',
    requestText:
      'Build a modern, attractive fashion boutique website called FashionHub. Customers should be able to browse clothing collections, filter by size and color, add items to cart, and purchase online with credit card. We also want user accounts with wishlists and an admin dashboard to manage inventory. We need this launched ASAP for the spring season. We will provide brand assets and photos later.',
    highlights: '5 confirmed · 3 unclear · 6 missing · Spring launch',
  },
  {
    id: 'demo-bakery',
    label: 'Demo 1 · Bakery Website (Proposal Example)',
    name: 'Neighborhood Bakery Website',
    category: 'Website / Local Business',
    contextNotes: 'Proposal benchmark example: client message requesting a bakery website.',
    requestText:
      'Build a modern website for my bakery quickly. It should show our products and allow customers to contact us. Make it attractive and mobile-friendly.',
    highlights: '4 confirmed · 3 unclear · 6 missing · Readiness 30/100',
  },
  {
    id: 'demo-restaurant',
    label: 'Demo 2 · Restaurant Website',
    name: 'Bistro Lumiere Restaurant Website',
    category: 'Website / Hospitality',
    contextNotes: 'Initial inquiry received via contact form.',
    requestText:
      'Build a modern website for my restaurant. It should have a homepage, menu page, contact page, online booking functionality, and mobile-friendly design. I need it as soon as possible. I will provide some images.',
    highlights: '6 explicit items · 2 vague phrases · 5 missing decisions',
  },
  {
    id: 'demo-ecommerce',
    label: 'Demo 3 · E-Commerce Store',
    name: 'Apparel Boutique E-Commerce Store',
    category: 'E-Commerce / Retail',
    contextNotes: 'Client email requesting an online storefront for clothing.',
    requestText:
      'Build a modern e-commerce website for my clothing business. Customers should browse products and purchase online. Add an admin panel. I need it ASAP. Make it simple and attractive.',
    highlights: '4 explicit items · 4 vague phrases · 6 missing decisions',
  },
  {
    id: 'demo-mobile-app',
    label: 'Demo 4 · Food Delivery App',
    name: 'Local Restaurant Food Delivery App',
    category: 'Mobile Application',
    contextNotes: 'WhatsApp message from local restaurant owner.',
    requestText:
      'Create a food delivery application for my local restaurant. Customers should see the menu and place orders. I want a clean design. Make it available quickly.',
    highlights: '3 explicit items · 2 vague phrases · 6 missing decisions',
  },
];
