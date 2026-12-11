import { Link, useParams } from 'react-router-dom';

const POLICIES = {
  about: {
    title: 'About Glamarc',
    updated: 'Shine in Your Own Way — Timeless Jewellery • Endless Elegance',
    intro: 'Glamarc is a contemporary Indian jewellery house built on one simple belief: everyday luxury should feel effortless, skin-friendly, and accessible to everyone.',
    sections: [
      ['1. Our Story', [
        'Born out of a love for delicate silhouettes and modern sparkle, Glamarc curates statement earrings, dainty necklaces, stackable rings, tennis bracelets, UV400 sunglasses, and blush-wrapped gift hampers designed for real Indian wardrobes — from college mornings and office meetings to sangeet nights and festive celebrations.',
        'Every piece in our catalogue is selected for comfort, weight balance, and lasting brilliance so you can wear it for hours without irritation or heaviness.',
      ]],
      ['2. Craftsmanship & Skin-Friendly Materials', [
        'We partner with skilled artisans and vetted jewellery workshops to craft pieces using anti-tarnish finishes, 18K gold and rose-gold plating, rhodium-finished alloys, hand-set zircon and American diamonds, and lustre pearls.',
        'All Glamarc jewellery is nickel-free and lead-free to keep sensitive skin comfortable through humid summers and long celebrations.',
      ]],
      ['3. Thoughtful Packaging & Gifting', [
        'Every order arrives in our signature blush pink Glamarc keepsake box with protective inner cushioning, a care card, and ribbon-ready presentation — making unboxing feel like a gift whether you are treating yourself or someone you love.',
      ]],
      ['4. Our Promise', [
        'Transparent pricing, same-day dispatch on eligible orders, secure Razorpay checkout, Cash on Delivery across serviceable Indian pincodes, and a hassle-free 7-day return & exchange window.',
      ]],
    ],
  },

  contact: {
    title: 'Contact Us',
    updated: 'We are here to help — Mon to Sat, 10:00 AM – 7:00 PM IST',
    intro: 'Have a question about sizing, styling, order tracking, bulk gifting, or returns? Reach out to the Glamarc Care Team using any of the channels below.',
    sections: [
      ['1. Customer Support', [
        'Email: support@glamarc.in (typical response within 4–12 business hours).',
        'WhatsApp / Phone: +91 00000 00000 (Mon–Sat, 10:00 AM – 7:00 PM IST; closed on national public holidays).',
        'When writing about an existing order, please include your Order Number (e.g., GLM-XXXX) and registered email or mobile number so we can assist you immediately.',
      ]],
      ['2. Order, Return & Exchange Help', [
        'For returns, exchanges, or damaged-item claims, email support@glamarc.in within 7 days of delivery with your Order ID and a 360-degree unboxing video (required for transit damage or missing-item claims).',
      ]],
      ['3. Corporate & Wedding Gifting', [
        'Planning bridesmaid hampers, festive corporate gifts, or bulk event favours? Write to us with your required quantity, budget per box, and delivery date for custom curated pricing and personalised notes.',
      ]],
      ['4. Social & Community', [
        'Tag us on Instagram and YouTube in your Glamarc looks to get featured in Glam Stories.',
      ]],
    ],
  },

  'shipping-policy': {
    title: 'Shipping Policy',
    updated: 'Last updated: December 2026',
    intro: 'This Shipping Policy explains how Glamarc processes, dispatches, delivers, and tracks orders across India. By placing an order on Glamarc, you agree to the timelines and conditions described below.',
    sections: [
      ['1. Order Processing & Same-Day Dispatch', [
        'Orders placed before 2:00 PM IST on business days (Monday through Saturday, excluding public holidays) are prioritised for same-day dispatch from our fulfilment studio.',
        'Orders placed after 2:00 PM IST, on Sundays, or on national/regional holidays are processed and handed over to our courier partners on the next business day.',
        'During mega festive sales, new collection drops, or high-volume promotional events, processing may take 1–2 additional business days. We will keep you notified by email or SMS.',
      ]],
      ['2. Shipping Charges & Free Shipping Threshold', [
        'Standard Shipping is FREE on all prepaid and eligible orders above ₹999 (after applying coupon discounts).',
        'For orders below ₹999, a flat shipping fee of ₹79 applies and is clearly displayed at checkout before payment.',
        'Any promotional free-shipping offers or coupon thresholds active on the storefront will automatically calculate in your cart and checkout summary.',
      ]],
      ['3. Estimated Delivery Timelines Across India', [
        'Metro Cities (Delhi NCR, Mumbai, Bengaluru, Hyderabad, Chennai, Kolkata, Pune, Ahmedabad): 2–4 business days from dispatch.',
        'Tier-2 & Tier-3 Cities: 4–6 business days from dispatch.',
        'Remote, North-East, Jammu & Kashmir, and Island Pincodes: 6–9 business days from dispatch depending on courier connectivity.',
        'Delivery estimates are provided by our logistics partners (such as BlueDart, Delhivery, Xpressbees, and DTDC) and are counted in business days excluding Sundays and public holidays.',
      ]],
      ['4. Cash on Delivery (COD) Orders', [
        'Cash on Delivery is available on serviceable pincodes across India for eligible cart totals.',
        'To prevent fraudulent bookings and failed deliveries, Glamarc reserves the right to verify COD orders via SMS, WhatsApp, or a brief confirmation call before dispatch. Unconfirmed COD orders may be automatically cancelled after 48 hours.',
        'Repeated refusal of COD parcels at the doorstep may result in COD being disabled for that account or phone number on future orders.',
      ]],
      ['5. Order Tracking & Delivery Notifications', [
        'Once your order is packed and handed to our courier partner, you will receive a tracking link and Air Waybill (AWB) number via email/SMS, and your status will update inside Account → My Orders.',
        'Please allow up to 12–24 hours after dispatch for the courier partner to scan and display the first live transit update.',
      ]],
      ['6. Delivery Attempts & Undelivered (RTO) Packages', [
        'Our courier partners make up to three (3) delivery attempts at the shipping address provided at checkout. Please ensure your phone number is reachable so the delivery executive can coordinate.',
        'If a parcel is returned to origin (RTO) due to an incorrect/incomplete address, unreachable phone number, or repeated refusal, we can re-ship the order once you confirm the corrected address (re-shipping fee of ₹79 applies) or issue a refund for prepaid orders after deducting forward & return shipping charges.',
      ]],
      ['7. Address Changes After Placing an Order', [
        'If you need to correct your shipping address or phone number, contact support@glamarc.in within 2 hours of placing the order (and before it is marked Packed/Shipped).',
        'Once an order is handed over to the courier, address modifications cannot be guaranteed and depend solely on courier policies.',
      ]],
      ['8. Tampered, Damaged, or Missing Items on Delivery', [
        'Every Glamarc parcel is sealed with tamper-evident packaging. If the outer box appears visibly torn, crushed, or opened at the time of delivery, please refuse the parcel and inform us immediately.',
        'For any claim regarding transit damage, wrong item, or missing piece, a continuous, unedited 360-degree unboxing video starting from the sealed shipping label is mandatory and must be shared within 48 hours of delivery.',
      ]],
      ['9. Split Shipments & Out-of-Stock Items', [
        'In rare instances where a multi-item order contains a piece that fails our final pre-dispatch quality check, we will contact you to either ship the available items immediately and refund the unavailable item, or offer a replacement of equal value.',
      ]],
      ['10. Force Majeure & Delays Beyond Our Control', [
        'Glamarc is not liable for delivery delays caused by extreme weather, natural calamities, strikes, regional restrictions, festivals, or courier operational disruptions. Our team will actively follow up with the logistics partner on your behalf until your jewellery reaches you safely.',
      ]],
    ],
  },

  'return-policy': {
    title: 'Return, Exchange & Refund Policy',
    updated: 'Last updated: December 2026',
    intro: 'We want you to love every piece of Glamarc jewellery you unbox. If something is not quite right, our 7-Day Easy Return & Exchange Policy makes resolving it simple, transparent, and fair.',
    sections: [
      ['1. 7-Day Return & Exchange Window', [
        'You may request a return or size/style exchange within seven (7) calendar days from the date of delivery as recorded by our courier partner.',
        'Requests raised after 7 days from delivery cannot be accepted.',
      ]],
      ['2. Eligibility & Condition Requirements', [
        'Items must be unused, unworn, unwashed, and in the exact same condition as received.',
        'All original Glamarc packaging — including the blush keepsake box, pouches, jewellery cards, tags, freebies, and invoice — must be returned intact.',
        'Items showing signs of wear, scratches, bent posts, perfume/lotion residue, or missing packaging will fail quality inspection and will be returned to the customer without a refund.',
      ]],
      ['3. Non-Returnable & Final-Sale Items', [
        'Customised, engraved, or personalised jewellery made to order.',
        'Gift cards, e-vouchers, and complimentary promotional freebies.',
        'Items explicitly marked "Final Sale" or "Clearance — No Returns" on the product page (unless received damaged or defective).',
        'For hygiene reasons, earrings whose hygiene seal has been broken are eligible only for replacement/refund if received damaged, defective, or incorrect.',
      ]],
      ['4. Damaged, Defective, or Wrong Item Received', [
        'Every piece undergoes a 2-step manual quality check before dispatch. However, if you receive a damaged, defective, or wrong item, or an item is missing from your box, please email support@glamarc.in within 48 hours of delivery.',
        'A continuous, unedited unboxing video clearly showing the sealed shipping label, opening of the package, and the defect/discrepancy is mandatory to process damaged or missing-item claims.',
        'Once verified, we will arrange a free reverse pickup and send a brand-new replacement or full refund at zero extra cost to you.',
      ]],
      ['5. How to Request a Return or Exchange', [
        'Step 1: Email support@glamarc.in or message our WhatsApp support with your Order Number, item name, reason for return/exchange, and photos (or unboxing video for damaged items).',
        'Step 2: Our team reviews and approves eligible requests within 24–48 business hours and schedules a reverse pickup from your delivery address.',
        'Step 3: Pack the jewellery securely in its original Glamarc box and outer protective parcel before handing it to the pickup executive. Always collect a pickup receipt or digital confirmation.',
      ]],
      ['6. Reverse Pickup & Self-Ship Pincodes', [
        'Reverse pickup is available across most serviceable Indian pincodes. Up to two (2) pickup attempts will be made.',
        'If your pincode does not support reverse pickup, we will share our studio return address so you can self-ship via Speed Post or a reliable tracked courier. Upon receipt and quality check, we reimburse standard self-shipping charges up to ₹100 as store credit or bank refund (with courier receipt).',
      ]],
      ['7. Quality Inspection & Refund Timelines', [
        'Once the returned parcel reaches our studio, our quality team inspects the item within 2–3 business days and notifies you by email.',
        'Prepaid Orders (Razorpay — UPI, Cards, Netbanking, Wallets): Approved refunds are initiated back to your original payment source within 2 business days of QC approval and typically reflect in 5–7 business days depending on your bank.',
        'Cash on Delivery (COD) Orders: Approved refunds are transferred via UPI or NEFT/IMPS bank transfer to the account details you verify with our support team (or as instant Glamarc store credit, if you prefer) within 3–5 business days of QC approval.',
        'Original shipping fees (if paid on orders below ₹999) are non-refundable unless the return is due to a damaged, defective, or incorrect item sent by Glamarc.',
      ]],
      ['8. Exchanges', [
        'Exchanges are subject to stock availability of the requested product or size. Once the original item passes quality check, your replacement is dispatched within 1–2 business days.',
        'If your desired replacement is out of stock, you may choose another item of equal value, opt for store credit, or receive a full refund.',
        'An order is eligible for one (1) exchange per item.',
      ]],
      ['9. Order Cancellations', [
        'You can cancel an order directly from Account → My Orders while its status is Pending or Confirmed (before it is packed/dispatched).',
        'For prepaid orders cancelled before dispatch, a 100% refund is automatically initiated to the original payment method within 5–7 business days.',
        'Once an order has been shipped, it cannot be cancelled in transit; you may request a return after delivery under the terms above.',
      ]],
    ],
  },

  'privacy-policy': {
    title: 'Privacy Policy',
    updated: 'Last updated: December 2026',
    intro: 'Glamarc ("we", "our", "us") respects your privacy and is committed to protecting the personal data you share with us. This Privacy Policy explains how we collect, use, store, safeguard, and disclose your information when you browse or shop on Glamarc, in alignment with the Information Technology Act, 2000 and India’s Digital Personal Data Protection (DPDP) Act, 2023.',
    sections: [
      ['1. Information We Collect', [
        'Account & Contact Details: Name, email address, mobile phone number, and encrypted password when you create an account.',
        'Shipping & Order Information: Delivery addresses, pincode, city, state, items purchased, coupon codes applied, and order history.',
        'Payment Metadata: Payment status, payment method (Razorpay or COD), and Razorpay transaction/order IDs. We NEVER collect, see, or store your full credit/debit card number, CVV, UPI PIN, or netbanking passwords.',
        'Device & Usage Data: Basic technical logs such as IP address, browser type, device viewport, and session security tokens used strictly for fraud prevention, rate limiting, and site reliability.',
        'Customer Communications: Messages, emails, photos, or unboxing videos you share with our support team when requesting assistance or returns.',
      ]],
      ['2. How We Use Your Information', [
        'To process, pack, ship, and deliver your jewellery orders and send real-time order and tracking updates.',
        'To verify online payments securely via Razorpay and prevent fraudulent or duplicate transactions.',
        'To manage your wishlist, saved addresses, account login, and customer support or return requests.',
        'To send promotional offers, restock alerts, or new-collection announcements only if you have opted in (you may unsubscribe at any time).',
        'To comply with Indian tax (GST), accounting, and legal obligations.',
      ]],
      ['3. Payment Processing & Security (Razorpay)', [
        'All online payments on Glamarc are processed through Razorpay, a PCI-DSS Level 1 compliant payment gateway.',
        'Payment signatures are cryptographically verified on our server before marking any order paid, and order totals are always computed from our server-side product database.',
      ]],
      ['4. Cookies & Local Storage', [
        'We use a secure, httpOnly authentication cookie to keep you signed in safely and protect your account from cross-site scripting (XSS) and CSRF attacks.',
        'We use browser localStorage strictly for lightweight preferences such as your guest shopping bag (before login), sound mute preference, and intro splash session state.',
        'We do not sell your browsing behaviour to third-party ad networks.',
      ]],
      ['5. How & With Whom We Share Information', [
        'We never sell, rent, or trade your personal data. We share only the minimum information required with trusted service providers who help us run Glamarc:',
        '• Logistics & Courier Partners (name, shipping address, phone number, and order value for delivery and COD collection).',
        '• Payment Gateway (Razorpay) for processing prepaid transactions and refunds.',
        '• Hosting & Database Infrastructure providers bound by strict confidentiality and security obligations.',
        '• Law enforcement or regulatory authorities only when legally required under applicable Indian law.',
      ]],
      ['6. Data Security Measures', [
        'Passwords are salted and hashed using bcrypt (cost factor 12) and are never stored in plain text.',
        'We enforce strict Content Security Policy (CSP) headers, HTTPS encryption in production, rate limiting on authentication and order endpoints, input validation, and account lockout protection against brute-force attempts.',
      ]],
      ['7. Data Retention', [
        'We retain your account and order records for as long as your account remains active or as required to fulfil orders, resolve disputes, honour returns, and meet Indian statutory tax/accounting retention periods (typically up to 8 years for GST/invoice records).',
      ]],
      ['8. Your Rights', [
        'Access & Correction: You can view and update your profile details and saved addresses anytime from Account → Profile / Addresses.',
        'Deletion & Withdrawal of Consent: You may request deletion of your account and non-statutory personal data by emailing support@glamarc.in from your registered email address. We will process verified requests within 15 business days.',
        'Opt-Out: You can opt out of marketing emails at any time by replying "Unsubscribe" or contacting support.',
      ]],
      ['9. Children’s Privacy', [
        'Glamarc is intended for users aged 18 and above (or minors shopping with parental/guardian supervision). We do not knowingly collect personal data from children under 18 without verifiable guardian consent.',
      ]],
      ['10. Grievance Officer & Policy Updates', [
        'In accordance with Indian IT and DPDP regulations, any privacy concerns or grievances may be directed to our Grievance Officer at support@glamarc.in (Subject: "Privacy Grievance"). We aim to acknowledge complaints within 48 hours and resolve them within 15 days.',
        'We may update this Privacy Policy periodically; the "Last updated" date at the top reflects the latest revision.',
      ]],
    ],
  },

  terms: {
    title: 'Terms & Conditions',
    updated: 'Last updated: December 2026',
    intro: 'Welcome to Glamarc. These Terms & Conditions ("Terms") govern your access to and use of the Glamarc website, services, and products. By browsing our store, creating an account, or placing an order, you agree to be bound by these Terms.',
    sections: [
      ['1. Eligibility & Account Responsibility', [
        'To place an order on Glamarc, you must be at least 18 years of age and legally capable of entering into a binding contract under the Indian Contract Act, 1872 (or using the site under the supervision of a parent or legal guardian).',
        'You are responsible for maintaining the confidentiality of your account credentials and for all activities occurring under your account. Notify us immediately at support@glamarc.in if you suspect unauthorised access.',
      ]],
      ['2. Product Descriptions, Colours & Handcrafted Variations', [
        'We strive to photograph and describe every piece accurately. However, slight variations in colour, tone, or lustre may occur due to studio lighting, camera lenses, or individual screen calibration.',
        'Because many Glamarc pieces feature hand-set stones, pearls, and delicate plating, minor artisan variations are natural and reflect authentic craftsmanship rather than defects.',
      ]],
      ['3. Pricing, Taxes & Promotional Coupons', [
        'All prices listed on Glamarc are in Indian Rupees (INR / ₹) and are inclusive of applicable GST unless stated otherwise.',
        'Prices, product availability, and offers may change without prior notice. Coupon codes (such as GLAM10 or WELCOME100) are subject to minimum order values, maximum discount caps, expiry dates, and cannot be combined unless explicitly stated.',
        'In the rare event of a typographical or system pricing error, Glamarc reserves the right to cancel the affected order and issue a full refund if payment was already collected.',
      ]],
      ['4. Order Acceptance, Stock Reservation & Cancellation', [
        'Your order confirmation email signifies receipt of your order; final contract acceptance occurs when your order is dispatched.',
        'For unpaid online checkout attempts, stock is temporarily held for up to 30 minutes, after which unpaid orders are automatically cancelled and inventory is released.',
        'Glamarc reserves the right to refuse or cancel orders suspected of fraud, bulk reselling, abusive return patterns, or unserviceable shipping addresses.',
      ]],
      ['5. Payments', [
        'Online payments are processed via Razorpay (UPI, Credit/Debit Cards, Netbanking, Wallets). Cash on Delivery (COD) is offered at our discretion on eligible pincodes.',
        'All payable amounts are verified server-side at checkout and payment confirmation. Glamarc is not responsible for bank/UPI declines or card issuer charges.',
      ]],
      ['6. Shipping, Returns & Exchanges', [
        'All deliveries, reverse pickups, exchanges, and refunds are governed by our Shipping Policy and Return, Exchange & Refund Policy, which form an integral part of these Terms.',
      ]],
      ['7. Intellectual Property', [
        'All content on Glamarc — including the Glamarc name, diamond-and-laurel logo, product photography, banners, graphics, copy, layout, and code — is the intellectual property of Glamarc or its licensors and is protected under Indian copyright and trademark laws.',
        'You may not reproduce, scrape, resell, or commercially exploit any portion of our storefront or imagery without prior written permission.',
      ]],
      ['8. Prohibited Conduct', [
        'You agree not to misuse the website by attempting unauthorised access, introducing malware, scraping prices/inventory via automated bots, placing fake COD orders, submitting false damage claims, or abusing coupon codes through multiple accounts.',
      ]],
      ['9. Limitation of Liability', [
        'To the fullest extent permitted by Indian law, Glamarc shall not be liable for any indirect, incidental, special, or consequential damages arising from your use of the website or products. Our total aggregate liability for any claim relating to an order shall not exceed the actual amount you paid for that order.',
      ]],
      ['10. Governing Law & Dispute Resolution', [
        'These Terms are governed by and construed in accordance with the laws of India. Any disputes arising out of or relating to your use of Glamarc shall be subject to the exclusive jurisdiction of the competent courts in India.',
        'We encourage you to contact support@glamarc.in first so our team can resolve any issue amicably and swiftly.',
      ]],
    ],
  },
};

const FAQ_GROUPS = [
  {
    group: '1. Orders & Payments',
    items: [
      ['How do I place an order on Glamarc?', 'Browse our collections, add your favourite pieces to your bag, click Checkout, choose or enter your delivery address, apply any coupon code (like GLAM10), and complete payment via Razorpay or Cash on Delivery.'],
      ['What payment methods do you accept?', 'We accept all major UPI apps (GPay, PhonePe, Paytm), Credit & Debit Cards (Visa, Mastercard, RuPay), Netbanking, and Wallets via Razorpay, as well as Cash on Delivery (COD) on serviceable Indian pincodes.'],
      ['Is it safe to pay online on Glamarc?', 'Yes, 100%. Every online payment is encrypted and processed through Razorpay (PCI-DSS Level 1 compliant). Glamarc never sees or stores your card details or UPI PIN.'],
      ['Why did my online payment fail, and what if money was deducted?', 'Occasionally banks or UPI networks experience brief timeouts. If money was debited for a failed order, Razorpay and your bank automatically reverse the amount to your account within 5–7 business days. You can also share the Razorpay payment ID with support@glamarc.in for quick assistance.'],
      ['Can I cancel or modify my order after placing it?', 'Yes — you can cancel directly from Account → My Orders while the order is Pending or Confirmed (before it is packed). For address corrections, email support@glamarc.in within 2 hours of ordering.'],
    ],
  },
  {
    group: '2. Shipping & Delivery',
    items: [
      ['How long does delivery take?', 'Orders placed before 2:00 PM IST ship the same business day. Metro cities typically receive delivery in 2–4 business days, Tier-2/3 cities in 4–6 business days, and remote locations in 6–9 business days.'],
      ['Do you offer Free Shipping?', 'Yes! Shipping is completely FREE on all orders above ₹999 (after discounts). Orders below ₹999 carry a flat ₹79 shipping charge.'],
      ['How can I track my order?', 'Log in and go to Account → My Orders to see live status updates (Confirmed → Packed → Shipped → Delivered) along with your courier tracking note. You also receive tracking updates via email/SMS once dispatched.'],
      ['What happens if I miss the delivery executive?', 'Our courier partner makes up to 3 delivery attempts and will call your registered mobile number. If all 3 attempts fail, the parcel returns to our studio and we can arrange re-shipping once you confirm your address.'],
    ],
  },
  {
    group: '3. Returns, Exchanges & Refunds',
    items: [
      ['What is your return & exchange policy?', 'We offer a 7-day easy return and exchange window from the date of delivery for unused jewellery in its original Glamarc box with all tags and packaging intact.'],
      ['What should I do if I receive a damaged, defective, or wrong item?', 'Please record a continuous, unedited 360-degree unboxing video starting from the sealed shipping label and email it with your Order ID to support@glamarc.in within 48 hours of delivery. We will arrange a free reverse pickup and send a replacement or full refund.'],
      ['How long do refunds take?', 'After our team receives and inspects the returned piece (2–3 business days), prepaid Razorpay refunds are credited back to your original payment method in 5–7 business days. COD refunds are sent via verified UPI or bank transfer in 3–5 business days.'],
      ['Are there any non-returnable items?', 'Customised/engraved pieces, gift cards, and items marked Final Sale are non-returnable unless received damaged or defective.'],
    ],
  },
  {
    group: '4. Jewellery Quality, Sizing & Care',
    items: [
      ['Is Glamarc jewellery anti-tarnish and skin-friendly?', 'Yes! Our pieces are crafted with anti-tarnish rhodium, 18K gold, and rose-gold finishes on nickel-free, lead-free alloys so they stay lightweight and gentle on sensitive skin.'],
      ['Is the jewellery waterproof?', 'While our anti-tarnish finishes resist everyday moisture and sweat far better than ordinary fashion jewellery, we recommend removing pieces before swimming, showering, or applying perfumes, hairspray, and lotions to keep the shine looking brand new for years.'],
      ['How should I store my Glamarc jewellery?', 'Wipe gently with a soft dry microfibre cloth after wearing and store each piece separately inside its blush Glamarc keepsake box or zip pouch away from direct sunlight and humidity.'],
      ['Are your rings and bracelets adjustable?', 'Many of our rings and link bracelets feature comfortable extension chains or open/stackable sizing. Check the product description on each Product Page for exact fit and material details.'],
    ],
  },
  {
    group: '5. Gifting, Coupons & Offers',
    items: [
      ['Do you have any discount codes for new shoppers?', 'Yes! Use code GLAM10 for 10% OFF on orders above ₹499, or WELCOME100 for flat ₹100 OFF on orders above ₹799 at checkout.'],
      ['Does Glamarc come in gift-ready packaging?', 'Every single order arrives in our signature blush pink Glamarc keepsake box, ready to gift straight out of the parcel. We also offer curated Glam Gift Boxes in our Gifts category.'],
      ['Can I place a bulk order for weddings or corporate gifting?', 'Absolutely! Reach out via support@glamarc.in with your quantity, preferred pieces, and event date for special bulk pricing and custom gift notes.'],
    ],
  },
  {
    group: '6. Account & Customer Support',
    items: [
      ['Do I need an account to browse or add to cart?', 'You can browse and build your shopping bag as a guest — your items will automatically merge into your account when you log in or sign up at checkout.'],
      ['How do I contact Glamarc customer care?', 'Email us at support@glamarc.in or message us on WhatsApp (+91 00000 00000) Monday through Saturday, 10:00 AM – 7:00 PM IST.'],
    ],
  },
];

export function StaticPage() {
  const { slug } = useParams();

  if (slug === 'faqs') {
    return (
      <div className="page container policy-wrap">
        <h1 className="page-title">Frequently Asked Questions</h1>
        <p className="policy-meta">Everything you need to know about orders, shipping, returns, jewellery care, and gifting at Glamarc.</p>
        <div className="policy-nav">
          <Link className="chip" to="/page/shipping-policy">Shipping Policy</Link>
          <Link className="chip" to="/page/return-policy">Return Policy</Link>
          <Link className="chip" to="/page/privacy-policy">Privacy Policy</Link>
          <Link className="chip" to="/page/terms">Terms &amp; Conditions</Link>
          <Link className="chip" to="/page/contact">Contact Us</Link>
        </div>
        <div className="faq-list">
          {FAQ_GROUPS.map((g) => (
            <section key={g.group} className="panel faq-group">
              <h2>{g.group}</h2>
              {g.items.map(([q, a]) => (
                <details key={q} className="faq-item" open>
                  <summary>{q}</summary>
                  <p>{a}</p>
                </details>
              ))}
            </section>
          ))}
        </div>
        <div className="panel policy-foot">
          <h3>Still have a question?</h3>
          <p>Our care team is happy to help Mon–Sat, 10:00 AM – 7:00 PM IST.</p>
          <Link className="btn btn-sm" to="/page/contact">Contact Glamarc Support →</Link>
        </div>
      </div>
    );
  }

  const p = POLICIES[slug];
  if (!p) return <NotFound />;

  return (
    <div className="page container policy-wrap">
      <h1 className="page-title">{p.title}</h1>
      <p className="policy-meta">{p.updated}</p>
      <div className="policy-nav">
        <Link className={`chip ${slug === 'shipping-policy' ? 'on' : ''}`} to="/page/shipping-policy">Shipping Policy</Link>
        <Link className={`chip ${slug === 'return-policy' ? 'on' : ''}`} to="/page/return-policy">Return Policy</Link>
        <Link className={`chip ${slug === 'privacy-policy' ? 'on' : ''}`} to="/page/privacy-policy">Privacy Policy</Link>
        <Link className={`chip ${slug === 'terms' ? 'on' : ''}`} to="/page/terms">Terms &amp; Conditions</Link>
        <Link className="chip" to="/page/faqs">FAQs</Link>
      </div>
      <article className="panel policy-body">
        <p className="policy-intro">{p.intro}</p>
        {p.sections.map(([heading, paras]) => (
          <section key={heading} className="policy-sec">
            <h2>{heading}</h2>
            {paras.map((text, idx) => <p key={idx}>{text}</p>)}
          </section>
        ))}
      </article>
      <div className="panel policy-foot">
        <h3>Need help with an order?</h3>
        <p>Reach out to us at <b>support@glamarc.in</b> or browse our quick answers.</p>
        <div style={{ display: 'flex', gap: '.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
          <Link className="btn btn-sm" to="/page/contact">Contact Us</Link>
          <Link className="btn btn-ghost btn-sm" to="/page/faqs">Read FAQs</Link>
        </div>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="page container" style={{ textAlign: 'center', padding: '4rem 0' }}>
      <div className="script" style={{ fontSize: '5rem', color: 'var(--berry)' }}>Oops ✦</div>
      <p>This page lost its sparkle.</p>
      <Link className="btn" to="/">Back to Glamarc</Link>
    </div>
  );
}

const POSTS = [
  ['5 Ways to Style Pearl Earrings', 'From brunch to wedding season - how to wear pearls without looking dated.', 'earrings'],
  ['How to Care for Your Jewellery', 'Keep the sparkle: store, clean and wear your pieces the right way.', 'necklaces'],
  ['Gifting Guide: Under ₹1,500', 'Thoughtful, pretty and budget friendly gifts she will actually wear.', 'gifts'],
];
export function Blog() {
  return (
    <div className="page container">
      <h1 className="page-title">The Glam Journal</h1>
      <div className="grid-p" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))' }}>
        {POSTS.map(([t, d, c]) => (
          <article className="pcard" key={t}><div className="pimg" style={{ aspectRatio: '16/10' }}><img src={`/images/cat-${c}.webp`} alt="" style={{ objectFit: 'cover', padding: 0 }} /></div>
            <div className="pinfo"><h3 style={{ margin: '.3rem 0' }}>{t}</h3><p style={{ color: 'var(--ink-soft)', fontSize: '.92rem' }}>{d}</p><Link className="btn btn-sm btn-ghost" to="/shop">Shop the look</Link></div></article>
        ))}
      </div>
    </div>
  );
}
