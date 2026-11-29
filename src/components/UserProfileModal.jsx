import React, { useState, useEffect, useMemo } from "react";
import {
  X, User, Lock, Save, Loader2, Camera, LogOut, Heart,
  Trash2, ExternalLink, ShieldCheck, Mail, Phone, BookOpen,
  Sparkles, CheckCircle2, Bookmark, Layers
} from "lucide-react";
import { addOrModifyProfilePicture } from "../supabase/userService";
import { supabase } from "../supabase/config";
import imageCompression from "browser-image-compression";
import toast from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import { getUserFacingError } from "../utils/errorHandler";
import "./UserProfileModal.css";

export default function UserProfileModal({ isOpen, onClose, user, books = [], onProfileUpdate }) {
  const [displayName, setDisplayName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [password, setPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [profilePictureUrl, setProfilePictureUrl] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [instagram, setInstagram] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [twitter, setTwitter] = useState("");
  const [facebook, setFacebook] = useState("");
  const [bio, setBio] = useState("");

  // 1 = Profile, 2 = Security, 3 = Contact, 4 = Social, 5 = Activity
  const [activeTab, setActiveTab] = useState(1);

  useEffect(() => {
    if (user && isOpen) {
      setDisplayName(user.profile?.display_name || user.user_metadata?.full_name || "");
      setPhoneNumber(user.phone || user.user_metadata?.phone_number || "");
      setPassword("");
      setProfilePictureUrl(user.profile?.profile_picture_url || user.user_metadata?.avatar_url || "");
      setInstagram(user.user_metadata?.social_instagram || "");
      setWhatsapp(user.user_metadata?.social_whatsapp || "");
      setTwitter(user.user_metadata?.social_twitter || "");
      setFacebook(user.user_metadata?.social_facebook || "");
      setBio(user.user_metadata?.bio || "");
      setActiveTab(1);
    }
  }, [user, isOpen]);

  const handleSave = async (e) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    let success = true;

    try {
      const { error: authError } = await supabase.auth.updateUser({
        data: {
          display_name: displayName,
          phone_number: phoneNumber,
          social_instagram: instagram,
          social_whatsapp: whatsapp,
          social_twitter: twitter,
          social_facebook: facebook,
          bio: bio
        }
      });
      if (authError) throw authError;

      try {
        const { error: dbError } = await supabase
          .from("users")
          .update({ display_name: displayName, phone_number: phoneNumber })
          .eq("id", user.id);
        if (dbError) console.warn("DB Update warn:", dbError);
      } catch (err) {
        console.warn("DB Update error:", err);
      }

      if (password.trim() !== "") {
        const { error: passError } = await supabase.auth.updateUser({ password });
        if (passError) {
          toast.error(getUserFacingError(passError, 'updatePassword'));
          success = false;
        } else {
          toast.success("Password updated successfully!");
        }
      }

      if (success) {
        toast.success("Profile updated successfully!");
        if (onProfileUpdate) onProfileUpdate();
      }
    } catch (error) {
      console.error("Profile update error:", error);
      toast.error(getUserFacingError(error, 'updateProfile'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleImageUpload = async (e) => {
    let file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return toast.error("Only JPEG, PNG and WEBP files are allowed");
    }
    setIsUploading(true);
    try {
      const options = { maxSizeMB: 0.15, maxWidthOrHeight: 800, useWebWorker: true, initialQuality: 0.8 };
      let compressedFile = file;
      try {
        compressedFile = await imageCompression(file, options);
      } catch (cErr) {
        console.warn("Compression failed, using original file:", cErr);
      }

      const publicUrl = await addOrModifyProfilePicture(user.id, compressedFile);
      if (publicUrl) {
        setProfilePictureUrl(publicUrl);
        await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });
        toast.success("Profile picture updated!");
        if (onProfileUpdate) onProfileUpdate();
      }
    } catch (err) {
      console.error(err);
      toast.error("Failed to upload image");
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveImage = async () => {
    if (!confirm("Are you sure you want to remove your profile picture?")) return;
    setIsUploading(true);
    try {
      const { error: dbError } = await supabase
        .from("users")
        .update({ profile_picture_url: null })
        .eq("id", user.id);
      if (dbError) throw dbError;

      await supabase.auth.updateUser({ data: { avatar_url: null } });
      setProfilePictureUrl("");
      toast.success("Profile picture removed!");
      if (onProfileUpdate) onProfileUpdate();
    } catch (err) {
      console.error(err);
      toast.error("Failed to remove profile picture");
    } finally {
      setIsUploading(false);
    }
  };

  const handleLogout = async () => {
    if (confirm("Are you sure you want to logout?")) {
      await supabase.auth.signOut();
      window.location.reload();
    }
  };

  const ME = (user?.profile?.display_name || user?.user_metadata?.full_name || user?.email?.split('@')[0] || "ME").toUpperCase().trim();

  const stats = useMemo(() => {
    let owned = 0;
    let read = 0;
    let reading = 0;
    let pages = 0;

    books.forEach(b => {
      const isOwned = (b.owner || "").toUpperCase().trim() === ME;
      if (isOwned) owned++;
      if (b.status === 'read') read++;
      if (b.status === 'reading') reading++;
      if (b.status === 'read') pages += (parseInt(b.pages) || 0);
    });

    return { owned, read, reading, pages };
  }, [books, ME]);

  const tabs = [
    { id: 1, label: "Profile", icon: <User size={15} /> },
    { id: 2, label: "Security", icon: <Lock size={15} /> },
    { id: 3, label: "Contact", icon: <Phone size={15} /> },
    { id: 4, label: "Socials", icon: <ExternalLink size={15} /> },
    { id: 5, label: "Activity", icon: <Sparkles size={15} /> },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="profile-redesign-overlay" onClick={onClose}>
          <motion.div
            className="profile-redesign-card"
            initial={{ scale: 0.92, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.92, opacity: 0, y: 20 }}
            transition={{ type: "spring", stiffness: 350, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Cover Banner */}
            <div className="profile-cover-banner">
              <button className="profile-modal-close" onClick={onClose} title="Close Profile">
                <X size={18} />
              </button>
            </div>

            {/* User Hero Section */}
            <div className="profile-hero-section">
              <div className="profile-avatar-container">
                <div className="profile-avatar-ring">
                  {profilePictureUrl ? (
                    <img src={profilePictureUrl} alt="Avatar" className="profile-avatar-img" />
                  ) : (
                    <div className="profile-avatar-placeholder">
                      {displayName ? displayName[0]?.toUpperCase() : user?.email?.[0]?.toUpperCase() || "U"}
                    </div>
                  )}
                </div>

                <div className="profile-avatar-actions">
                  <label className="profile-camera-btn" title="Upload new avatar">
                    {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
                    <input type="file" accept="image/jpeg, image/png, image/webp" style={{ display: 'none' }} onChange={handleImageUpload} disabled={isUploading} />
                  </label>
                  {profilePictureUrl && (
                    <button className="profile-trash-btn" onClick={handleRemoveImage} title="Remove picture" disabled={isUploading}>
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              <div className="profile-hero-details">
                <div className="profile-name-row">
                  <h2 className="profile-user-name">{displayName || user?.email?.split('@')[0] || "Account"}</h2>
                  <span className="profile-role-tag">
                    <ShieldCheck size={12} /> {user?.profile?.role || "User"}
                  </span>
                </div>
                <div className="profile-email-badge">
                  <Mail size={12} /> {user?.email}
                </div>
                {bio && <p className="profile-bio-snippet">{bio}</p>}
              </div>
            </div>

            {/* Segmented Horizontal Navigation Tabs */}
            <div className="profile-nav-tabs">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  className={`profile-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {activeTab === tab.id && (
                    <motion.div
                      layoutId="activeProfileTabPill"
                      className="profile-tab-indicator"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                </button>
              ))}
            </div>

            {/* Content Body Area */}
            <div className="profile-body-content">
              {activeTab === 1 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="profile-form-grid">
                  <div className="profile-input-group">
                    <label>Display Name</label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Your full name or handle"
                    />
                  </div>

                  <div className="profile-input-group">
                    <label>Bio (Short Description)</label>
                    <textarea
                      value={bio}
                      onChange={(e) => {
                        if (e.target.value.length <= 120) setBio(e.target.value);
                      }}
                      placeholder="Share a short book lover bio (max 120 chars)"
                      rows={2}
                      maxLength={120}
                    />
                    <span className="profile-char-count">{bio.length} / 120</span>
                  </div>

                  <button className="profile-save-btn" onClick={handleSave} disabled={isSaving}>
                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    <span>Save Changes</span>
                  </button>
                </motion.div>
              )}

              {activeTab === 2 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="profile-form-grid">
                  <p className="profile-tab-desc">Keep your MN-Library account secure by updating your password regularly.</p>
                  <div className="profile-input-group">
                    <label>New Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter at least 6 characters"
                    />
                  </div>
                  <button className="profile-save-btn" onClick={handleSave} disabled={isSaving}>
                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Lock size={16} />}
                    <span>Update Password</span>
                  </button>
                </motion.div>
              )}

              {activeTab === 3 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="profile-form-grid">
                  <div className="profile-input-group">
                    <label>Email Address</label>
                    <input
                      type="email"
                      value={user?.email || ""}
                      readOnly
                      className="readonly-input"
                    />
                  </div>
                  <div className="profile-input-group">
                    <label>Phone / Contact Number</label>
                    <input
                      type="tel"
                      value={phoneNumber}
                      onChange={(e) => setPhoneNumber(e.target.value)}
                      placeholder="+91 or country code phone number"
                    />
                  </div>
                  <button className="profile-save-btn" onClick={handleSave} disabled={isSaving}>
                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    <span>Update Contact</span>
                  </button>
                </motion.div>
              )}

              {activeTab === 4 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="profile-form-grid">
                  <div className="profile-input-group">
                    <label>Instagram</label>
                    <div className="profile-input-with-action">
                      <input
                        type="text"
                        value={instagram}
                        onChange={(e) => setInstagram(e.target.value)}
                        placeholder="instagram.com/username or @handle"
                      />
                      {instagram && (
                        <a href={instagram.startsWith('http') ? instagram : `https://${instagram}`} target="_blank" rel="noopener noreferrer" className="profile-ext-link">
                          <ExternalLink size={16} />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="profile-input-group">
                    <label>WhatsApp</label>
                    <div className="profile-input-with-action">
                      <input
                        type="text"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="+919876543210"
                      />
                      {whatsapp && (
                        <a href={whatsapp.startsWith('http') ? whatsapp : `https://wa.me/${whatsapp.replace(/[^\d+]/g, '')}`} target="_blank" rel="noopener noreferrer" className="profile-ext-link">
                          <ExternalLink size={16} />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="profile-input-group">
                    <label>Twitter / X</label>
                    <div className="profile-input-with-action">
                      <input
                        type="text"
                        value={twitter}
                        onChange={(e) => setTwitter(e.target.value)}
                        placeholder="twitter.com/username"
                      />
                      {twitter && (
                        <a href={twitter.startsWith('http') ? twitter : `https://${twitter}`} target="_blank" rel="noopener noreferrer" className="profile-ext-link">
                          <ExternalLink size={16} />
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="profile-input-group">
                    <label>Facebook</label>
                    <div className="profile-input-with-action">
                      <input
                        type="text"
                        value={facebook}
                        onChange={(e) => setFacebook(e.target.value)}
                        placeholder="facebook.com/username"
                      />
                      {facebook && (
                        <a href={facebook.startsWith('http') ? facebook : `https://${facebook}`} target="_blank" rel="noopener noreferrer" className="profile-ext-link">
                          <ExternalLink size={16} />
                        </a>
                      )}
                    </div>
                  </div>

                  <button className="profile-save-btn" onClick={handleSave} disabled={isSaving}>
                    {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    <span>Save Social Links</span>
                  </button>
                </motion.div>
              )}

              {activeTab === 5 && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="profile-stats-grid">
                  <div className="profile-stat-box">
                    <div className="profile-stat-icon purple"><Layers size={20} /></div>
                    <div className="profile-stat-info">
                      <span className="profile-stat-val">{stats.owned}</span>
                      <span className="profile-stat-lbl">Owned Books</span>
                    </div>
                  </div>

                  <div className="profile-stat-box">
                    <div className="profile-stat-icon emerald"><CheckCircle2 size={20} /></div>
                    <div className="profile-stat-info">
                      <span className="profile-stat-val">{stats.read}</span>
                      <span className="profile-stat-lbl">Finished Reading</span>
                    </div>
                  </div>

                  <div className="profile-stat-box">
                    <div className="profile-stat-icon blue"><BookOpen size={20} /></div>
                    <div className="profile-stat-info">
                      <span className="profile-stat-val">{stats.reading}</span>
                      <span className="profile-stat-lbl">Currently Reading</span>
                    </div>
                  </div>

                  <div className="profile-stat-box">
                    <div className="profile-stat-icon amber"><Sparkles size={20} /></div>
                    <div className="profile-stat-info">
                      <span className="profile-stat-val">{stats.pages.toLocaleString()}</span>
                      <span className="profile-stat-lbl">Total Pages Read</span>
                    </div>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Profile Footer */}
            <div className="profile-modal-footer">
              <button className="profile-logout-action-btn" onClick={handleLogout} title="Sign Out">
                <LogOut size={16} />
                <span>Log Out</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
