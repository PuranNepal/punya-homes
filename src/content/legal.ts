// Draft page copy. Every page that uses it shows a review notice: none of this is approved
// wording. Describe only what the site actually does today; never claim compliance.

export type ContentSection = { heading: string; body: string[]; links?: { label: string; href: string }[] };

export const LEGAL_REVIEW_NOTICE = "Requires broker/legal review";
export const GUIDE_REVIEW_NOTICE = "Placeholder copy — requires owner and broker review";

export const PRIVACY_SECTIONS: ContentSection[] = [
  {
    heading: "What we collect",
    body: [
      "When you send a message, ask about a home, request a showing, or send your saved homes to Punya, we store your contact details and messages, along with the homes you asked about.",
      "When you save a search, we store your saved searches and alert settings: the search, your name and email, and how often you want alerts.",
      "We keep a record of your consent choices, such as whether you agreed to receive email, and when.",
      "To limit spam, we keep a hashed (one-way scrambled) version of your IP address with each submission. We do not store the address itself.",
    ],
  },
  {
    heading: "Saved homes",
    body: [
      "Saved homes are kept only in your browser on this device. They are not sent to us unless you choose to send them to Punya.",
    ],
  },
  {
    heading: "How we use it",
    body: [
      "We use what you send to reply to you, to arrange showings you ask for, and to email the alerts you confirmed. Your information goes to Punya Nepal, who works with Realty ONE Group Music City.",
      "This section will name the email and customer-relationship services used to process your information once they are chosen.",
    ],
  },
  {
    heading: "Cookies and other services",
    body: [
      "This site does not use advertising or analytics cookies.",
      "The search map loads map images from OpenStreetMap, which receives your browser's request for them.",
    ],
  },
  {
    heading: "Your choices",
    body: [
      "Every alert email has links to change or stop your alerts, and a Delete my information option that asks us to delete your information.",
      "You can also ask us to delete your information by sending a message.",
    ],
    links: [{ label: "Contact Punya", href: "/contact" }],
  },
];

export const TERMS_SECTIONS: ContentSection[] = [
  {
    heading: "Using this site",
    body: [
      "This site helps you look for homes in Middle Tennessee and contact Punya Nepal, REALTOR®, with Realty ONE Group Music City.",
      "Listing information is provided for your personal use and may change or become unavailable at any time. Check important details with Punya before you rely on them.",
    ],
  },
  {
    heading: "Estimates",
    body: [
      "The mortgage calculator gives rough estimates only. It is not a loan offer, pre-approval, or financing commitment.",
    ],
  },
  {
    heading: "Changes",
    body: ["These terms may change. The version on this page is the current one."],
  },
];

export const FAIR_HOUSING_SECTIONS: ContentSection[] = [
  {
    heading: "Our commitment",
    body: [
      "Everyone looking for a home deserves equal treatment. Search filters on this site describe homes, never the people who might live in them.",
    ],
  },
  {
    heading: "Learn more or raise a concern",
    body: [
      "If you believe you have experienced housing discrimination, you can contact the U.S. Department of Housing and Urban Development (HUD) or the Tennessee Human Rights Commission.",
    ],
  },
];

export const ACCESSIBILITY_SECTIONS: ContentSection[] = [
  {
    heading: "Our goal",
    body: [
      "We want everyone to be able to use this site. It is designed with WCAG 2.2 AA in mind: it is built to work with a keyboard, with text descriptions for images, labels on forms, and colors chosen for readable contrast.",
    ],
  },
  {
    heading: "Tell us about a problem",
    body: [
      "If any part of this site is hard to use, please let us know what you were trying to do, and we will help you another way while we work on a fix.",
    ],
    links: [{ label: "Contact Punya", href: "/contact" }],
  },
];

export const BUY_STEPS: ContentSection[] = [
  {
    heading: "Talk with Punya",
    body: [
      "Start with a conversation about what you are looking for, your budget, and your timeline. Punya will explain the buyer representation agreement and its terms before showings.",
    ],
    links: [{ label: "Request a buyer consultation", href: "/contact?type=consultation" }],
  },
  {
    heading: "Get pre-approved by a lender",
    body: [
      "A licensed lender can tell you how much you may be able to borrow. A pre-approval letter also shows sellers you are ready to buy.",
    ],
    links: [{ label: "Estimate a monthly payment", href: "/mortgage-calculator" }],
  },
  {
    heading: "Search and tour homes",
    body: ["Look at homes online, save the ones you like, and ask Punya to set up showings."],
    links: [{ label: "Search homes", href: "/search" }],
  },
  {
    heading: "Make an offer",
    body: ["When you find the right home, Punya will help you prepare an offer and negotiate with the seller."],
  },
  {
    heading: "Inspections and appraisal",
    body: [
      "After your offer is accepted, you can have the home inspected, and your lender will usually order an appraisal.",
    ],
  },
  {
    heading: "Closing",
    body: ["You sign the final paperwork, the loan is funded, and you get the keys."],
  },
];
