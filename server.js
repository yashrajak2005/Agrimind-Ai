const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' })); // Higher limit for base64 images

// MongoDB Connection
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/agrimind';
mongoose.connect(MONGODB_URI)
    .then(() => console.log('✅ Connected to MongoDB'))
    .catch(err => console.error('❌ MongoDB Connection Error:', err));

// --- MODELS ---

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: String,
    photoBase64: String,
    createdAt: { type: Date, default: Date.now }
});

const vehicleSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String,
    rate: String,
    unit: String,
    loc: String,
    img: String,
    owner: String,
    status: { type: String, default: 'available' },
    queue: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now }
});

const cropSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    name: String,
    price: String,
    qty: String,
    phone: String,
    img: String,
    farmer: String,
    createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', userSchema);
const Vehicle = mongoose.model('Vehicle', vehicleSchema);
const Crop = mongoose.model('Crop', cropSchema);

// --- AUTH MIDDLEWARE ---

const auth = async (req, res, next) => {
    try {
        const token = req.header('Authorization').replace('Bearer ', '');
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'agrimind_secret_key');
        const user = await User.findById(decoded.id);
        if (!user) throw new Error();
        req.user = user;
        req.token = token;
        next();
    } catch (e) {
        res.status(401).send({ error: 'Please authenticate.' });
    }
};

// --- ROUTES ---

// 1. Auth Routes
app.post('/api/auth/register', async (req, res) => {
    try {
        const { name, email, password, phone, photoBase64 } = req.body;
        const hashedPassword = await bcrypt.hash(password, 8);
        const user = new User({ name, email, password: hashedPassword, phone, photoBase64 });
        await user.save();
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'agrimind_secret_key');
        res.status(201).send({ user, token });
    } catch (e) {
        res.status(400).send({ error: 'Registration failed. Email might be in use.' });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        const user = await User.findOne({ email });
        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).send({ error: 'Invalid login credentials.' });
        }
        const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET || 'agrimind_secret_key');
        res.send({ user, token });
    } catch (e) {
        res.status(500).send();
    }
});

// 2. Vehicle Routes
app.get('/api/vehicles', async (req, res) => {
    try {
        const vehicles = await Vehicle.find().sort({ createdAt: -1 });
        res.send(vehicles);
    } catch (e) {
        res.status(500).send();
    }
});

app.post('/api/vehicles', auth, async (req, res) => {
    try {
        const vehicle = new Vehicle({ ...req.body, userId: req.user._id, owner: req.user.name });
        await vehicle.save();
        res.status(201).send(vehicle);
    } catch (e) {
        res.status(400).send(e);
    }
});

// 3. Crop Routes
app.get('/api/crops', async (req, res) => {
    try {
        const crops = await Crop.find().sort({ createdAt: -1 });
        res.send(crops);
    } catch (e) {
        res.status(500).send();
    }
});

app.post('/api/crops', auth, async (req, res) => {
    try {
        const crop = new Crop({ ...req.body, userId: req.user._id, farmer: req.user.name });
        await crop.save();
        res.status(201).send(crop);
    } catch (e) {
        res.status(400).send(e);
    }
});

// 4. User Listings (for Dashboard)
app.get('/api/my-listings', auth, async (req, res) => {
    try {
        const vehicles = await Vehicle.find({ userId: req.user._id });
        const crops = await Crop.find({ userId: req.user._id });
        res.send({ vehicles, crops, user: req.user });
    } catch (e) {
        res.status(500).send();
    }
});

// 5. Deletion
app.delete('/api/listings/:type/:id', auth, async (req, res) => {
    try {
        const { type, id } = req.params;
        let deleted;
        if (type === 'vehicles') {
            deleted = await Vehicle.findOneAndDelete({ _id: id, userId: req.user._id });
        } else if (type === 'crops') {
            deleted = await Crop.findOneAndDelete({ _id: id, userId: req.user._id });
        }
        if (!deleted) return res.status(404).send();
        res.send(deleted);
    } catch (e) {
        res.status(500).send();
    }
});

// 6. Update Profile
app.patch('/api/user/profile', auth, async (req, res) => {
    try {
        const updates = Object.keys(req.body);
        updates.forEach(update => req.user[update] = req.body[update]);
        await req.user.save();
        res.send(req.user);
    } catch (e) {
        res.status(400).send(e);
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
