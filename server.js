// ══════════════════════════════════════════════════
//  EcoTrack — server.js  (Enhanced v2)
//  Node.js + Express + MongoDB + JWT Auth + Bcrypt
//
//  SETUP:
//    1. npm install express mongoose multer cors bcryptjs jsonwebtoken dotenv
//    2. Make sure MongoDB is running locally
//    3. node server.js
//    4. Open http://localhost:3000
// ══════════════════════════════════════════════════

const express    = require('express');
const mongoose   = require('mongoose');
const multer     = require('multer');
const cors       = require('cors');
const path       = require('path');
const fs         = require('fs');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');

const app  = express();
const PORT = 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'ecotrack_super_secret_2024_change_in_production';

// ── MongoDB Connection ───────────────────────────
const MONGO_URI = 'mongodb://127.0.0.1:27017/ecotrack';

mongoose.connect(MONGO_URI)
  .then(() => console.log('✅ Connected to MongoDB — database: ecotrack'))
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
    process.exit(1);
  });

// ══════════════════════════════════════════════════
//  SCHEMAS & MODELS
// ══════════════════════════════════════════════════

// ── User Schema ──────────────────────────────────
const userSchema = new mongoose.Schema({
  name      : { type: String, required: true, trim: true },
  email     : { type: String, required: true, unique: true, lowercase: true, trim: true },
  password  : { type: String, required: true, minlength: 6 },
  role      : { type: String, default: 'user', enum: ['user', 'admin'] },
  ecoPoints : { type: Number, default: 0 },
  totalItems: { type: Number, default: 0 },
  co2Saved  : { type: Number, default: 0 },  // kg CO2 saved (estimated)
  avatar    : { type: String, default: '' },
  isActive  : { type: Boolean, default: true },
}, { timestamps: true });

// Hash password before saving
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  try {
    this.password = await bcrypt.hash(this.password, 12);
  } catch (err) {
    console.error('Password hashing error:', err);
    throw err;
  }
});

// Compare password method
userSchema.methods.comparePassword = async function(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

const User = mongoose.model('User', userSchema);

// ── EWaste Schema ────────────────────────────────
const ewasteSchema = new mongoose.Schema({
  userId     : { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: false },
  userName   : { type: String, default: 'Guest' },
  deviceType : { type: String, required: true },
  brand      : { type: String, default: '' },
  quantity   : { type: String, required: true },
  condition  : { type: String, default: '' },
  location   : { type: String, required: true },
  notes      : { type: String, default: '' },
  status     : { type: String, default: 'pending', enum: ['pending','transit','processing','complete','payment'] },
  photoUrl   : { type: String, default: null },
  photoName  : { type: String, default: null },
  ecoPoints  : { type: Number, default: 0 },
  co2Saved   : { type: Number, default: 0 },
}, { timestamps: true });

const EWaste = mongoose.model('EWaste', ewasteSchema);

// ── Recycling Center Schema ──────────────────────
const centerSchema = new mongoose.Schema({
  name        : { type: String, required: true },
  city        : { type: String, required: true },
  address     : { type: String, required: true },
  phone       : { type: String, default: '' },
  email       : { type: String, default: '' },
  rating      : { type: Number, default: 4.5 },
  capacity    : { type: String, default: 'Medium' },
  certifications: [{ type: String }],
  acceptedItems : [{ type: String }],
  operatingHours: { type: String, default: 'Mon–Sat: 9AM–6PM' },
  description : { type: String, default: '' },
  emoji       : { type: String, default: '🏭' },
  gradient    : { type: String, default: 'linear-gradient(135deg,#0d3d1f,#1a6b35)' },
  totalProcessed: { type: Number, default: 0 },
  isActive    : { type: Boolean, default: true },
}, { timestamps: true });

const RecyclingCenter = mongoose.model('RecyclingCenter', centerSchema);

// ══════════════════════════════════════════════════
//  AUTH MIDDLEWARE
// ══════════════════════════════════════════════════

function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

  if (!token) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(403).json({ error: 'Invalid or expired token. Please login again.' });
  }
}

// Optional auth (doesn't block, but adds user if token exists)
function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (token) {
    try {
      req.user = jwt.verify(token, JWT_SECRET);
    } catch (e) { /* ignore */ }
  }
  next();
}

// ── Uploads Folder ────────────────────────────────
const UPLOADS_DIR = path.join(__dirname, 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR);

// ── Multer Config ─────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + file.originalname.replace(/\s+/g, '-');
    cb(null, uniqueName);
  }
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|webp|gif/;
  if (allowed.test(path.extname(file.originalname).toLowerCase())) cb(null, true);
  else cb(new Error('Only image files allowed'), false);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 10 * 1024 * 1024 } });

// ── Middleware ─────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));
app.use('/uploads', express.static(UPLOADS_DIR));

// ══════════════════════════════════════════════════
//  AUTH ROUTES
// ══════════════════════════════════════════════════

// ── POST /api/auth/register ──────────────────────
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'Name, email and password are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    // Check if email already exists
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const user = await User.create({ name, email, password });
    const token = jwt.sign({ id: user._id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    console.log('✅ New user registered:', user.email);

    res.status(201).json({
      message: 'Account created successfully!',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role, ecoPoints: user.ecoPoints }
    });
  } catch (err) {
    console.error('❌ Register error:', err.message);
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

// ── POST /api/auth/login ─────────────────────────
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    // Find user — MUST exist
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(401).json({ error: 'No account found with this email. Please register first.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ error: 'Your account has been deactivated.' });
    }

    // Verify password
    const isValid = await user.comparePassword(password);
    if (!isValid) {
      return res.status(401).json({ error: 'Incorrect password. Please try again.' });
    }

    const token = jwt.sign({ id: user._id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, { expiresIn: '7d' });

    console.log('✅ User logged in:', user.email);

    res.json({
      message: 'Login successful!',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role, ecoPoints: user.ecoPoints, totalItems: user.totalItems, co2Saved: user.co2Saved }
    });
  } catch (err) {
    console.error('❌ Login error:', err.message);
    res.status(500).json({ error: 'Server error during login.' });
  }
});

// ── GET /api/auth/me ─────────────────────────────
app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching profile.' });
  }
});

// ── PUT /api/auth/change-password ────────────────
app.put('/api/auth/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id);

    const isValid = await user.comparePassword(currentPassword);
    if (!isValid) return res.status(401).json({ error: 'Current password is incorrect.' });

    if (newPassword.length < 6) return res.status(400).json({ error: 'New password must be at least 6 characters.' });

    user.password = newPassword;
    await user.save();
    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ error: 'Error changing password.' });
  }
});

// ══════════════════════════════════════════════════
//  EWASTE ROUTES
// ══════════════════════════════════════════════════

// Calculate eco points & CO2 saved based on device type + quantity
function calcEcoImpact(deviceType, quantity) {
  const qty = parseInt(quantity) || 1;
  const type = deviceType.toLowerCase();

  const impactMap = {
    laptop: { points: 50, co2: 0.5 },
    phone: { points: 20, co2: 0.2 },
    battery: { points: 15, co2: 0.3 },
    monitor: { points: 40, co2: 0.4 },
    desktop: { points: 60, co2: 0.6 },
    tablet: { points: 30, co2: 0.3 },
    printer: { points: 35, co2: 0.35 },
    default: { points: 10, co2: 0.1 },
  };

  const match = Object.keys(impactMap).find(k => type.includes(k)) || 'default';
  const base = impactMap[match];
  return { points: base.points * qty, co2: base.co2 * qty };
}

// ── POST /api/submit-ewaste ──────────────────────
app.post('/api/submit-ewaste', optionalAuth, upload.single('photo'), async (req, res) => {
  try {
    const { deviceType, brand, quantity, condition, location, notes } = req.body;

    if (!deviceType?.trim()) return res.status(400).json({ error: 'Device type is required.' });
    if (!quantity) return res.status(400).json({ error: 'Quantity is required.' });
    if (!location) return res.status(400).json({ error: 'Location is required.' });

    const impact = calcEcoImpact(deviceType, quantity);

    const doc = {
      deviceType: deviceType.trim(),
      brand: (brand || '').trim(),
      quantity,
      condition: condition || '',
      location,
      notes: (notes || '').trim(),
      ecoPoints: impact.points,
      co2Saved: impact.co2,
    };

    if (req.user) {
      doc.userId = req.user.id;
      doc.userName = req.user.name;
    }

    if (req.file) {
      doc.photoUrl  = '/uploads/' + req.file.filename;
      doc.photoName = req.file.originalname;
    }

    const saved = await EWaste.create(doc);

    // Update user stats if logged in
    if (req.user) {
      await User.findByIdAndUpdate(req.user.id, {
        $inc: { ecoPoints: impact.points, totalItems: parseInt(quantity) || 1, co2Saved: impact.co2 }
      });
    }

    console.log('📦 E-waste saved:', saved._id, '|', saved.deviceType, '|', saved.location);

    res.status(201).json({
      message: 'E-waste submitted successfully!',
      requestId: saved._id,
      ecoPoints: impact.points,
      co2Saved: impact.co2,
      data: saved
    });
  } catch (err) {
    console.error('❌ Error saving:', err.message);
    res.status(500).json({ error: 'Server error: ' + err.message });
  }
});

// ── GET /api/requests ────────────────────────────
app.get('/api/requests', optionalAuth, async (req, res) => {
  try {
    let query = {};
    // If logged in as non-admin, only show own requests
    if (req.user && req.user.role !== 'admin') {
      query.userId = req.user.id;
    }
    const requests = await EWaste.find(query).sort({ createdAt: -1 });
    res.json(requests);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch requests.' });
  }
});

// ── GET /api/requests/:id ────────────────────────
app.get('/api/requests/:id', async (req, res) => {
  try {
    const request = await EWaste.findById(req.params.id);
    if (!request) return res.status(404).json({ error: 'Request not found.' });
    res.json(request);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching request.' });
  }
});

// ── PUT /api/requests/:id/status ─────────────────
app.put('/api/requests/:id/status', authMiddleware, async (req, res) => {
  try {
    const { status } = req.body;
    const updated = await EWaste.findByIdAndUpdate(req.params.id, { status }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Request not found.' });
    res.json({ message: 'Status updated.', data: updated });
  } catch (err) {
    res.status(500).json({ error: 'Error updating status.' });
  }
});

// ── DELETE /api/requests/:id ─────────────────────
app.delete('/api/requests/:id', authMiddleware, async (req, res) => {
  try {
    const found = await EWaste.findById(req.params.id);
    if (!found) return res.status(404).json({ error: 'Request not found.' });

    if (found.photoUrl) {
      const filePath = path.join(__dirname, found.photoUrl);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    // Reverse eco points if user exists
    if (found.userId) {
      await User.findByIdAndUpdate(found.userId, {
        $inc: { ecoPoints: -found.ecoPoints, totalItems: -(parseInt(found.quantity) || 1), co2Saved: -found.co2Saved }
      });
    }

    await EWaste.findByIdAndDelete(req.params.id);
    res.json({ message: 'Request deleted.' });
  } catch (err) {
    res.status(500).json({ error: 'Error deleting request.' });
  }
});

// ── GET /api/stats ───────────────────────────────
app.get('/api/stats', async (req, res) => {
  try {
    const total    = await EWaste.countDocuments();
    const pending  = await EWaste.countDocuments({ status: 'pending' });
    const complete = await EWaste.countDocuments({ status: 'complete' });
    const transit  = await EWaste.countDocuments({ status: 'transit' });
    const users    = await User.countDocuments({ isActive: true });

    // Total eco impact
    const impact = await EWaste.aggregate([
      { $group: { _id: null, totalCO2: { $sum: '$co2Saved' }, totalPoints: { $sum: '$ecoPoints' } } }
    ]);

    res.json({
      total, pending, complete, transit, users,
      totalCO2: impact[0]?.totalCO2 || 0,
      totalPoints: impact[0]?.totalPoints || 0
    });
  } catch (err) {
    res.status(500).json({ error: 'Error fetching stats.' });
  }
});

// ── GET /api/recent-activity ─────────────────────
app.get('/api/recent-activity', async (req, res) => {
  try {
    const recent = await EWaste.find().sort({ createdAt: -1 }).limit(6)
      .select('deviceType location status createdAt userName quantity');
    res.json(recent);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching activity.' });
  }
});

// ══════════════════════════════════════════════════
//  RECYCLING CENTERS ROUTES
// ══════════════════════════════════════════════════

// ── GET /api/centers ─────────────────────────────
app.get('/api/centers', async (req, res) => {
  try {
    let centers = await RecyclingCenter.find({ isActive: true });

    // Seed default centers if DB is empty
    if (centers.length === 0) {
      const defaults = [
        {
          name: 'GreenTech Recycling',
          city: 'Pune',
          address: 'Plot 45, Bhosari MIDC, Pune – 411026',
          phone: '+91 20-2714-8800',
          email: 'contact@greentech-pune.in',
          rating: 4.8,
          capacity: 'Large',
          certifications: ['ISO 14001', 'E-Stewards', 'CPCB Certified'],
          acceptedItems: ['Laptops', 'Phones', 'Monitors', 'Batteries', 'Printers', 'Servers'],
          operatingHours: 'Mon–Sat: 8AM–7PM',
          description: 'Maharashtra\'s premier e-waste facility with zero-landfill commitment. We safely dismantle, sort, and recover materials from all consumer electronics.',
          emoji: '🏭',
          gradient: 'linear-gradient(135deg,#0d3d1f,#1a6b35)',
          totalProcessed: 12500,
        },
        {
          name: 'EcoCycle Facility',
          city: 'Mumbai',
          address: '12, Kurla Industrial Estate, Mumbai – 400070',
          phone: '+91 22-2674-5500',
          email: 'info@ecocycle-mumbai.in',
          rating: 4.6,
          capacity: 'Large',
          certifications: ['ISO 14001', 'R2 Certified', 'CPCB Certified'],
          acceptedItems: ['All Electronics', 'IT Equipment', 'Household Appliances'],
          operatingHours: 'Mon–Sat: 9AM–6PM',
          description: 'Smart tracking-based recycling hub serving Greater Mumbai. RFID-enabled item tracking from pickup to final processing.',
          emoji: '♻️',
          gradient: 'linear-gradient(135deg,#1a4a6b,#2e7d9a)',
          totalProcessed: 9800,
        },
        {
          name: 'CleanCircuit Labs',
          city: 'Delhi',
          address: 'Sector 63, Noida, Delhi NCR – 201301',
          phone: '+91 11-4505-7700',
          email: 'hello@cleancircuit.in',
          rating: 4.5,
          capacity: 'Medium',
          certifications: ['E-Stewards', 'CPCB Certified'],
          acceptedItems: ['Batteries', 'Circuit Boards', 'Semiconductors', 'Phones'],
          operatingHours: 'Mon–Fri: 10AM–5PM',
          description: 'Specializing in battery and circuit board material recovery. Industry-leading extraction rates for gold, silver, and rare earth metals.',
          emoji: '🔋',
          gradient: 'linear-gradient(135deg,#4a1a6b,#7a2e9a)',
          totalProcessed: 6200,
        },
        {
          name: 'ReNew Electronics Hub',
          city: 'Bengaluru',
          address: 'Peenya Industrial Area, Bengaluru – 560058',
          phone: '+91 80-4173-9900',
          email: 'care@renewhub.in',
          rating: 4.7,
          capacity: 'Large',
          certifications: ['ISO 14001', 'R2 Certified', 'BIS Approved'],
          acceptedItems: ['Laptops', 'Desktops', 'Phones', 'Tablets', 'Peripherals'],
          operatingHours: 'Mon–Sat: 8AM–8PM',
          description: 'South India\'s largest refurbishment and responsible disposal hub. Devices with life left are repaired and donated to schools under the DigitalIndia initiative.',
          emoji: '💻',
          gradient: 'linear-gradient(135deg,#6b3a1a,#9a5a2e)',
          totalProcessed: 15300,
        },
      ];
      centers = await RecyclingCenter.insertMany(defaults);
      console.log('🌱 Seeded default recycling centers');
    }

    res.json(centers);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching centers.' });
  }
});

// ── GET /api/centers/:id ─────────────────────────
app.get('/api/centers/:id', async (req, res) => {
  try {
    const center = await RecyclingCenter.findById(req.params.id);
    if (!center) return res.status(404).json({ error: 'Center not found.' });
    res.json(center);
  } catch (err) {
    res.status(500).json({ error: 'Error fetching center.' });
  }
});

// ── Catch-all ────────────────────────────────────
app.use((req, res) => {
  res.sendFile(__dirname + '/index.html');
});

// ── Start Server ──────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('🌱  EcoTrack v2 server running!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`   Browser:  http://localhost:${PORT}`);
  console.log(`   MongoDB:  mongodb://127.0.0.1:27017/ecotrack`);
  console.log(`   Auth:     JWT (7d expiry)`);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});
