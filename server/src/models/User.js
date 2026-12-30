import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const addressSchema = new mongoose.Schema(
  {
    label: { type: String, default: 'Home', maxlength: 30 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    phone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
    line1: { type: String, required: true, trim: true, maxlength: 160 },
    line2: { type: String, trim: true, maxlength: 160 },
    city: { type: String, required: true, trim: true, maxlength: 60 },
    state: { type: String, required: true, trim: true, maxlength: 60 },
    pincode: { type: String, required: true, match: /^[1-9]\d{5}$/ },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const MAX_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 120 },
    emailVerified: { type: Boolean, default: false },
    phone: { type: String, match: /^[6-9]\d{9}$/ },
    avatar: { type: String, default: '', maxlength: 500 },
    gender: { type: String, enum: ['', 'female', 'male', 'prefer_not_to_say'], default: '' },
    dob: { type: String, default: '', match: /^$|^\d{4}-\d{2}-\d{2}$/ },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user', index: true },
    addresses: [addressSchema],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Product' }],
    loginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    passwordChangedAt: { type: Date, select: false },
    refreshTokenHash: { type: String, select: false },
    tokenVersion: { type: Number, default: 0, select: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 12);
  if (!this.isNew) {
    this.passwordChangedAt = new Date(Date.now() - 1000);
    this.tokenVersion = (this.tokenVersion || 0) + 1;
    this.refreshTokenHash = undefined;
  }
});

userSchema.methods.comparePassword = function (plain) {
  return bcrypt.compare(plain, this.password);
};

userSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil > Date.now());
};

userSchema.methods.registerFailedLogin = async function () {
  const expired = this.lockUntil && this.lockUntil < Date.now();
  const attempts = expired ? 1 : (this.loginAttempts || 0) + 1;
  const set = { loginAttempts: attempts };
  if (attempts >= MAX_ATTEMPTS) set.lockUntil = new Date(Date.now() + LOCK_MS);
  await this.constructor.updateOne({ _id: this._id }, { $set: set, ...(expired ? { $unset: { lockUntil: 1 } } : {}) });
};

userSchema.methods.resetLoginAttempts = async function () {
  await this.constructor.updateOne({ _id: this._id }, { $set: { loginAttempts: 0 }, $unset: { lockUntil: 1 } });
};

userSchema.set('toJSON', {
  transform: (_d, ret) => {
    delete ret.password;
    delete ret.loginAttempts;
    delete ret.lockUntil;
    delete ret.passwordChangedAt;
    delete ret.refreshTokenHash;
    delete ret.tokenVersion;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('User', userSchema);
