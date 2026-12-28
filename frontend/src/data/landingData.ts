export const CLINIC_INFO = {
  name: 'Aurelia Dental Studio & Implant Centre',
  doctorName: 'Dr. Arjun Mehta, BDS, MDS',
  credentials: 'BDS, MDS (Endodontics & Implantology) · Digital Smile Specialist',
  registrationNo: 'KSDC-94821 · 15+ Years Dental Excellence',
  phoneDisplay: '+91 70029 16522',
  phoneHref: 'tel:+917002916522',
  emergencyPhoneDisplay: '+91 70029 16522',
  emergencyPhoneHref: 'tel:+917002916522',
  whatsappNumber: '917002916522',
  whatsappText: 'Hello Aurelia Health, I would like to book an appointment.',
  email: 'agarwaljorhat.900@gmail.com',
  address: '42, 100 Feet Road, Indiranagar, Bengaluru, Karnataka 560038',
  mapsQueryUrl: 'https://maps.google.com/?q=100+Feet+Road+Indiranagar+Bengaluru',
  mapsEmbedUrl:
    'https://www.google.com/maps?q=Indiranagar,Bengaluru,Karnataka&output=embed',
};

export const CLINIC_TIMINGS = [
  { day: 'Monday – Friday', morning: '09:30 AM – 01:30 PM', evening: '04:00 PM – 08:30 PM', status: 'Open' },
  { day: 'Saturday', morning: '09:30 AM – 02:30 PM', evening: '04:30 PM – 07:00 PM', status: 'Open' },
  { day: 'Sunday', morning: '10:00 AM – 01:00 PM', evening: 'Emergency On-Call', status: 'Limited' },
];

export const DOCTOR_AVAILABILITY = [
  { day: 'Mon', slots: ['09:30 AM', '11:00 AM', '05:00 PM'], available: true },
  { day: 'Tue', slots: ['10:00 AM', '12:30 PM', '06:00 PM'], available: true },
  { day: 'Wed', slots: ['09:30 AM', '11:30 AM', '05:30 PM'], available: true },
  { day: 'Thu', slots: ['10:00 AM', '04:30 PM', '07:00 PM'], available: true },
  { day: 'Fri', slots: ['09:30 AM', '12:00 PM', '05:00 PM'], available: true },
  { day: 'Sat', slots: ['10:00 AM', '12:30 PM'], available: true },
  { day: 'Sun', slots: ['Emergency Only'], available: false },
];

export const SPECIALIZATIONS = [
  {
    id: 'endodontics',
    title: 'Painless Root Canal (Endodontics)',
    summary: 'Microscope-assisted single-sitting root canal therapy with digital apex locator.',
    highlight: 'Single Sitting',
  },
  {
    id: 'implants',
    title: 'Dental Implants & Crowns',
    summary: '3D CBCT-guided titanium implants and biocompatible zirconia crowns.',
    highlight: 'Lifetime Care',
  },
  {
    id: 'orthodontics',
    title: 'Clear Aligners & Braces',
    summary: '3D intraoral scanned invisible aligners and ceramic self-ligating braces.',
    highlight: 'Digital Scan',
  },
  {
    id: 'cosmetic',
    title: 'Smile Design & Whitening',
    summary: 'Laser teeth whitening, porcelain veneers, and minimally invasive bonding.',
    highlight: 'US-FDA Tech',
  },
  {
    id: 'periodontics',
    title: 'Gum Care & Ultrasonic Scaling',
    summary: 'Pain-free ultrasonic tartar removal, laser gum contouring & bad breath therapy.',
    highlight: 'Preventive',
  },
  {
    id: 'pediatric_dental',
    title: 'Pediatric & Gentle Dentistry',
    summary: 'Cavity prevention, fluoride varnish, and painless milk-tooth care for kids.',
    highlight: 'Child Friendly',
  },
];

export const SERVICES = [
  {
    title: 'Comprehensive Dental Checkup & RVG X-Ray',
    desc: 'Full oral exam with low-radiation digital RVG X-ray and digital treatment plan.',
    duration: '20 min',
    fee: '₹600',
  },
  {
    title: 'Single-Sitting Root Canal Therapy',
    desc: 'Rotary endodontics under local anesthesia for painless tooth preservation.',
    duration: '45 min',
    fee: '₹4,500',
  },
  {
    title: 'Ultrasonic Scaling & Polishing',
    desc: 'Deep stain removal and gum health restoration with airflow polishing.',
    duration: '30 min',
    fee: '₹1,200',
  },
  {
    title: 'Zirconia Crown & Bridge',
    desc: 'CAD/CAM precision-milled metal-free ceramic crowns with 10-year warranty.',
    duration: '40 min',
    fee: '₹7,500',
  },
  {
    title: 'Dental Implant Placement',
    desc: 'Computer-guided Swiss/German implant placement with minimal recovery time.',
    duration: '60 min',
    fee: '₹24,000',
  },
  {
    title: 'Video Dental Consultation',
    desc: 'Online toothache triage, X-ray second opinion & digital e-Prescription.',
    duration: '15 min',
    fee: '₹400',
  },
];

export const GALLERY_ITEMS = [
  {
    id: 'g1',
    category: 'Consultation',
    title: 'Private Consultation Suite',
    caption: 'Calm, sound-insulated doctor consultation room with digital vitals display.',
    accent: 'from-emerald-50 to-teal-50',
  },
  {
    id: 'g2',
    category: 'Diagnostics',
    title: 'Point-of-Care Diagnostics Lab',
    caption: 'Automated ECG, spirometry, and rapid blood biomarker testing in under 15 minutes.',
    accent: 'from-sky-50 to-indigo-50',
  },
  {
    id: 'g3',
    category: 'Dental & Derm',
    title: 'Sterile Procedure & Dental Bay',
    caption: 'Class-B autoclave sterilization with ergonomic German dental & dermatology chairs.',
    accent: 'from-rose-50 to-amber-50',
  },
  {
    id: 'g4',
    category: 'Lounge',
    title: 'Paperless Reception & Lounge',
    caption: 'Check-in via WhatsApp QR token with live waiting-time display.',
    accent: 'from-slate-100 to-zinc-50',
  },
];

export const TESTIMONIALS = [
  {
    name: 'Ananya Deshmukh',
    treatment: 'Preventive Health & Thyroid',
    rating: 5,
    quote:
      'Dr. Arjun listens with patience and explains every lab marker clearly. Getting my prescription and follow-up reminder on WhatsApp made everything effortless.',
  },
  {
    name: 'Karthik Subramanian',
    treatment: 'Sports Physiotherapy',
    rating: 5,
    quote:
      'After my ACL surgery, the rehab team got me back to running in 12 weeks. Booking slots online and zero waiting room chaos sets this clinic apart.',
  },
  {
    name: 'Meera & Kabir Rao',
    treatment: 'Pediatrics & Dental Care',
    rating: 5,
    quote:
      'Spotless clinic, warm staff, and genuinely transparent pricing. Our entire family visits Aurelia Health for both routine check-ups and dental care.',
  },
];

export const BLOGS = [
  {
    id: 'b1',
    category: 'Metabolic Health',
    readTime: '4 min read',
    date: 'Dec 18, 2026',
    title: '5 Early Signs of Insulin Resistance You Can Reverse Naturally',
    excerpt:
      'Fasting glucose alone often misses early metabolic shifts. Learn which markers—like fasting insulin and HbA1c trends—matter most.',
    body: 'Insulin resistance develops years before fasting blood sugar crosses the diabetic threshold. Monitoring post-meal energy dips, waist-to-height ratio, triglycerides, and fasting insulin allows clinicians to intervene early with targeted resistance training, protein-first meals, and restorative sleep.',
  },
  {
    id: 'b2',
    category: 'Physiotherapy',
    readTime: '3 min read',
    date: 'Dec 10, 2026',
    title: 'Desk Posture Reset: A 5-Minute Spine Mobility Routine',
    excerpt:
      'Simple thoracic extension and hip flexor drills to eliminate end-of-day neck stiffness and lower back fatigue.',
    body: 'Prolonged sitting tightens the anterior hip capsule and weakens the deep cervical flexors. Performing 60 seconds of thoracic extensions over a chair back, chin tucks, and doorway pec stretches every 90 minutes reduces disc load by up to 35%.',
  },
  {
    id: 'b3',
    category: 'Dental & Skin',
    readTime: '5 min read',
    date: 'Dec 02, 2026',
    title: 'Why Oral Microbiome Health Directly Impacts Heart Wellness',
    excerpt:
      'Clinical evidence linking gum inflammation to systemic vascular health—and how twice-yearly cleanings protect both.',
    body: 'Chronic periodontal inflammation introduces oral bacteria and inflammatory cytokines into the bloodstream. Routine ultrasonic scaling, interdental cleaning, and early cavity detection lower systemic CRP levels and protect long-term cardiovascular health.',
  },
];

export const FAQS = [
  {
    q: 'How do I book an in-person or video appointment?',
    a: 'Use the Book Appointment section on this page, tap the sticky Book button on mobile, or message us directly on WhatsApp. You will receive an instant booking reference and calendar reminder.',
  },
  {
    q: 'Do you accept walk-in patients and medical emergencies?',
    a: 'Yes. Walk-in patients are accommodated via our live token queue, and our 24/7 Emergency Contact line connects directly to our on-call clinical coordinator for urgent triage.',
  },
  {
    q: 'Can I receive my prescription and bills on WhatsApp or Email?',
    a: 'Every consultation generates a digitally signed PDF prescription and GST-compliant receipt that is automatically delivered to your WhatsApp and email.',
  },
  {
    q: 'Is parking and wheelchair access available at the clinic?',
    a: 'Yes, we offer dedicated basement patient parking, elevator access, and wheelchair-friendly consultation suites on 100 Feet Road, Indiranagar.',
  },
];

export const TIME_SLOTS = [
  '09:30 AM',
  '10:15 AM',
  '11:00 AM',
  '12:00 PM',
  '04:30 PM',
  '05:30 PM',
  '06:30 PM',
  '07:30 PM',
];
