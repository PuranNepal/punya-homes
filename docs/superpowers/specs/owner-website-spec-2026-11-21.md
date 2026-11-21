# Owner's website spec (as provided, 2026-11-21)

> Saved verbatim for reference. Where it conflicts with [2026-11-21-punya-homes-website-design.md](2026-11-21-punya-homes-website-design.md), the design doc wins (see its §4 for why).

BUILD THE PUNYA HOMES REAL ESTATE WEBSITE

You are now responsible for designing and implementing the Punya Homes website using the project requirements and architecture already established.
Read the existing project documentation before making changes.
This website should feel like a premium, trustworthy, modern real estate platform.
Its property search experience should be comparable in usability to leading real estate websites, while maintaining a distinct visual identity.
Do not copy proprietary designs, logos, or assets from Zillow, Redfin, Realtor.com, or other competitors.

## 1. DESIGN DIRECTION
Brand: PUNYA HOMES
Tagline: "Find Your Perfect Home in Middle Tennessee"
Professional identity: Punya Nepal · REALTOR® · Realty ONE Group Music City
Design personality: Professional, Modern, Trustworthy, Elegant, Welcoming, Easy to navigate, Mobile-friendly, Premium without being overly luxurious.
Suggested visual style: Clean white backgrounds, Deep navy accents, Subtle gold highlights, Dark charcoal typography, Spacious layouts, High-quality imagery, Rounded cards, Clear buttons, Accessible typography.
Create a distinctive design system with reusable components. Ensure adequate color contrast and keyboard accessibility.

## 2. HOMEPAGE
**Header** — PUNYA HOMES. Navigation: Home, Search Homes, Buy a Home, Mortgage Calculator, About Punya, Contact. Primary call-to-action: "Find Your Home". The header must also accommodate brokerage identification required by Tennessee advertising rules.

**Hero section** — Large professional real estate image. Headline: "Your Next Home Starts Here". Supporting text: "Explore homes for sale throughout Middle Tennessee and get personalized assistance from Punya Nepal." Primary search interface: Location input, Price range, Bedrooms, Bathrooms, Search button. Secondary button: "Contact Punya".

**Popular locations** — Location cards for: Nashville, Antioch, Smyrna, La Vergne, Murfreesboro, Franklin, Brentwood, Mount Juliet. Clicking a location should open the property search page with that location selected.

**Featured properties** — Grid of featured properties. Each card: Property image, Listing price, Address, Bedrooms, Bathrooms, Square footage, Property type, Listing status, Favorite button, View Details button. In development mode, use fictional sample properties.

**Why work with Punya?** — Introduce Punya as a real estate professional serving Middle Tennessee. Highlight: Personalized buyer assistance, Local market knowledge, Property search support, Showing coordination, Guidance through the buying process. Do not invent professional achievements, sales volume, testimonials, awards, or years of experience.

**Buyer consultation** — Section inviting visitors to contact Punya for help purchasing a home. Button: "Schedule a Buyer Consultation".

**Footer** — Agent name, Brokerage name, Brokerage telephone number, Contact information, Privacy policy, Terms of use, Fair housing information, Required IDX attribution and disclaimers when applicable. Use configurable placeholders for any contact information not yet supplied. Do not invent telephone numbers, email addresses, or office addresses.

## 3. PROPERTY SEARCH PAGE
This is the most important page of the website.
**Filters** — Location: City, ZIP code, Address, Neighborhood. Price: Minimum, Maximum. Bedrooms: Any, 1+, 2+, 3+, 4+, 5+. Bathrooms: Any, 1+, 2+, 3+, 4+. Property type: Single-family, Townhome, Condominium, Multifamily, Land (if supported by the authorized data source). Additional: Minimum square footage, Maximum square footage, Lot size, Year built, Garage, New construction, HOA fee, Listing status, Days on market (if authorized). Do not expose filters unsupported by the selected data provider in production.
**Results** — Property cards, Result count, Sorting options, Pagination or incremental loading, Map view, List view, Mobile-friendly filters. Sorting: Newest listings, Lowest price, Highest price, Largest square footage. Results must update when filters change. Keep search filters synchronized with the page URL so buyers can share searches.

## 4. PROPERTY DETAILS PAGE
**Main** — Property photographs, Price, Address, City and ZIP code, Bedrooms, Bathrooms, Square footage, Lot size, Year built, Property type, Listing status.
**Additional (when authorized and available)** — Property description, Interior features, Exterior features, Parking information, Heating and cooling, HOA information, Property tax information, School information, Listing brokerage attribution, MLS listing identifier. Do not invent missing property information.
**Buyer contact panel** — Heading: "Interested in This Home?" Supporting text: "Contact Punya Nepal for more information or to request a private showing." Buttons: Schedule a Showing, Ask a Question, Call Punya, Send a Message. Easily accessible on desktop and mobile. Do not suggest that Punya is the listing agent unless the listing data confirms that relationship.
**Similar properties** — Based on Location, Price range, Property type, Bedrooms.

## 5. SCHEDULE A SHOWING
Fields: Property address, Property identifier, Buyer name, Email, Phone number, Preferred showing date, Preferred time, Additional message.
The form must: Validate input, Prevent spam, Save the request, Notify the administrator when configured, Display a confirmation message.
A showing request is not a confirmed appointment. Display: "Your showing request has been received. Punya will contact you to confirm availability." Do not automatically promise access to a property.

## 6. BUYER ACCOUNTS
Allow visitors to browse properties without registering. Registration should be optional. Registered buyers can: Save favorite properties, Save searches, Review previous inquiries, Update account information, Manage notification preferences. Implement secure authentication. Do not require account creation merely to view ordinary property information unless required by the eventual IDX provider.
*(Superseded by design doc §4.2 / §5.8: no buyer accounts.)*

## 7. MORTGAGE CALCULATOR
Inputs: Home price, Down payment, Interest rate, Loan term, Estimated property taxes, Homeowners insurance, HOA fees, Estimated mortgage insurance.
Outputs: Principal and interest, Estimated monthly taxes, Estimated insurance, HOA fees, Mortgage insurance, Total estimated monthly payment.
Clearly label estimates. Include a disclaimer that calculations do not constitute a loan offer or financing approval.

## 8. ABOUT PUNYA PAGE
Display: Punya Nepal, REALTOR®, Realty ONE Group Music City. Sections: Professional introduction, Service areas, Buyer representation services, Homebuying assistance, Contact information. Use placeholder text where biographical information has not been provided. Do not fabricate credentials or achievements. Include space for a professional portrait.

## 9. CONTACT PAGE
Features: Contact form, Phone link, Email link, Buyer consultation request, Service area information. Store submitted inquiries securely. Show appropriate privacy and communication-consent notices.

## 10. ADMINISTRATIVE DASHBOARD
**Leads** — View inquiries, Search leads, Filter leads, Update lead status, Add notes, View property of interest. Statuses: New, Contacted, Qualified, Showing Requested, Actively Searching, Under Contract, Closed, Inactive.
**Showing requests** — View requests, Review requested dates, Update request status, Record follow-up notes.
**Website settings** — Agent display name, Brokerage name, Brokerage telephone, Agent contact information, Service areas, Homepage text, Featured locations, IDX provider configuration, Required disclaimers.
Protect administrative routes using authentication and role-based access controls.

## 11. SAMPLE PROPERTY DATA
At least 100 fictional property records. Realistic Middle Tennessee market categories without representing fictional listings as real properties. Varied: Cities, Prices, Bedrooms, Bathrooms, Property types, Square footage, Lot sizes, Construction years, Listing statuses. Licensed placeholder images or generated demonstration imagery. Clearly identify as demonstration data. Must allow meaningful testing of all search filters.

## 12. IDX READINESS
Implement the mock property provider first. Provider selection: `PROPERTY_DATA_PROVIDER=mock`; future: `PROPERTY_DATA_PROVIDER=authorized_idx`. The authorized IDX provider must remain disabled until: Broker approval is obtained; Realtracs authorization is confirmed; Provider credentials are issued; Provider-specific integration requirements are implemented; Compliance checks are completed. Do not assume the provider supports unrestricted database synchronization. Respect the provider's permitted integration methods.

## 13. SEO AND PERFORMANCE
Descriptive page titles, Meta descriptions, Clean URLs, Structured metadata where appropriate, Responsive images, Fast page loading, Accessible navigation, Mobile optimization. Prevent indexing of private development environments. Do not publish fictional property listings to search engines. In production, follow any IDX restrictions governing indexing and caching.

## 14. MOBILE EXPERIENCE
Responsive navigation, Mobile-friendly search filters, Fast property browsing, Easy image galleries, Tap-to-call, Simple showing request forms, Readable property details, Accessible buttons. Must work on iPhone, Android phones, iPad, Desktop browsers.

## 15. TESTING
Automated tests for: Property searches, Filter combinations, Property details, Saved properties, Buyer registration, Login and logout, Showing requests, Contact forms, Lead storage, Administrator permissions, Mortgage calculations, Mock IDX provider, Responsive layouts. Test error states and empty search results. Verify that development data cannot accidentally be presented as live MLS data.

## 16. DEVELOPMENT WORKFLOW
Phase 1: Project setup, design system, navigation, homepage. Phase 2: Mock property database and search. Phase 3: Property details and inquiry forms. Phase 4: Buyer accounts and saved searches. Phase 5: Mortgage calculator and agent profile. Phase 6: Administrative dashboard and lead management. Phase 7: IDX provider interface and integration preparation. Phase 8: Testing, security review, private staging. Phase 9: Production integration and launch after required approvals.
After each phase: Run the application; Check for errors; Run relevant tests; Explain what was completed; Identify remaining work.

## 17. DEFINITION OF DONE
Runs locally; all primary pages work; property search works with fictional data; filters work; details pages work; showing request forms work; buyer inquiries are stored; administrator can review leads; mortgage calculator works; responsive design; automated tests pass; IDX interfaces prepared; no unauthorized MLS connection; website remains private; documentation explains how to activate an authorized IDX provider later.

## 18. START IMPLEMENTATION
Read the project documentation. Implement the approved architecture. Build a polished, functional website rather than static mockups. Maintainable components and clear code organization. Do not publish or deploy without explicit approval. The final product should be ready for a real estate professional to use after completing the necessary regulatory, brokerage, and IDX authorization steps.
