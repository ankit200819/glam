import { Link, useParams } from 'react-router-dom';

const PAGES = {
  about: ['About Glamarc', ['Glamarc is a jewellery label built on one simple idea: everyone deserves to shine in their own way.', 'From delicate pearl bows to statement crystals, every piece is designed to be lightweight, skin-friendly and priced for everyday glam.', 'Edit this text in client/src/pages/Static.jsx.']],
  contact: ['Contact Us', ['Email: support@glamarc.in', 'WhatsApp / Phone: +91 00000 00000', 'Hours: Mon–Sat, 10am – 7pm IST', '(Replace with your real details.)']],
  'shipping-policy': ['Shipping Policy', ['Free shipping on orders above the free-shipping threshold; a flat fee applies below it.', 'Orders are packed within 1–2 business days and delivered in 3–7 business days across India.', 'You will receive tracking updates once your order ships.']],
  'return-policy': ['Return Policy', ['Easy 7-day returns on unused items in original packaging.', 'Refunds are issued to the original payment method within 5–7 business days of the item reaching us.', 'Customised items and gift cards are not returnable.']],
  'privacy-policy': ['Privacy Policy', ['We collect only what we need to process your order: name, contact details, address and order history.', 'Payments are handled by Razorpay; we never see or store your card details.', 'We never sell your data. You can request deletion any time by contacting support.', '(Have this reviewed by a lawyer before launch.)']],
  terms: ['Terms & Conditions', ['By using this site you agree to these terms. Prices and availability may change without notice.', 'We reserve the right to cancel orders in case of pricing errors or suspected fraud.', '(Have this reviewed by a lawyer before launch.)']],
  faqs: ['FAQs', ['How long does delivery take? — 3–7 business days.', 'Is cash on delivery available? — Yes, on eligible pincodes.', 'Is the jewellery waterproof? — We recommend keeping it dry to preserve the finish.', 'How do I track my order? — My Orders in your account.']],
};

export function StaticPage() {
  const { slug } = useParams();
  const p = PAGES[slug];
  if (!p) return <NotFound />;
  return (
    <div className="page container" style={{ maxWidth: 820 }}>
      <h1 className="page-title">{p[0]}</h1>
      <div className="panel">{p[1].map((t, i) => <p key={i} style={{ marginTop: i ? '.8rem' : 0 }}>{t}</p>)}</div>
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
