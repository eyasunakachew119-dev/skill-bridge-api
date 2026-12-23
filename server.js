const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const database = process.env.DATABASE_URL
  ? require('./postgres-database')
  : require('./database');

const app = express();
const port = process.env.PORT || 3000;
const jwtSecret = process.env.JWT_SECRET || 'skill-bridge-development-secret';

app.use(cors());
app.use(express.json({ limit: '1mb' }));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const allowed = [
      'image/jpeg',
      'image/png',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/octet-stream',
    ];
    const allowedExtensions = ['.jpg', '.jpeg', '.png', '.pdf', '.doc', '.docx'];
    callback(null, allowed.includes(file.mimetype) && allowedExtensions.includes(extension));
  },
});

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function issueToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, jwtSecret, { expiresIn: '7d' });
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    const payload = jwt.verify(token, jwtSecret);
    const user = await database.findUserById(payload.sub);
    if (!user) return res.status(401).json({ error: 'Invalid session' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access required' });
  next();
}

function route(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

app.post('/api/auth/register', route(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (await database.findUserByEmail(email)) {
    return res.status(409).json({ error: 'An account with this email already exists' });
  }

  const user = await database.createUser(name.trim(), email.trim().toLowerCase(), await bcrypt.hash(password, 10));
  res.status(201).json({ token: issueToken(user), user: publicUser(user) });
}));

app.post('/api/auth/login', route(async (req, res) => {
  const { email, password } = req.body;
  const user = await database.findUserByEmail(email || '');
  if (!user || !(await bcrypt.compare(password || '', user.password_hash))) {
    return res.status(401).json({ error: 'Email or password is incorrect' });
  }
  res.json({ token: issueToken(user), user: publicUser(user) });
}));

app.get('/api/auth/me', authenticate, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

app.post('/api/auth/change-password', authenticate, route(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new passwords are required' });
  }
  if (newPassword.length < 8 || !/\d/.test(newPassword)) {
    return res.status(400).json({ error: 'New password must be at least 8 characters and include a number' });
  }
  if (!(await bcrypt.compare(currentPassword, req.user.password_hash))) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }
  await database.updatePassword(req.user.id, await bcrypt.hash(newPassword, 10));
  res.json({ success: true, message: 'Password changed successfully' });
}));

app.post('/api/auth/password-reset', (req, res) => {
  if (!req.body.email) return res.status(400).json({ error: 'Email is required' });
  res.json({ success: true, message: 'If the account exists, a reset link has been sent' });
});

app.get('/api/profile', authenticate, route(async (req, res) => {
  res.json(await database.getProfile(req.user.id));
}));

app.put('/api/profile', authenticate, route(async (req, res) => {
  const profile = await database.updateProfile(req.user.id, req.body);
  res.json(profile);
}));

app.post('/api/profile/skills', authenticate, route(async (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: 'Skill name is required' });
  res.status(201).json(await database.addSkill(req.user.id, req.body));
}));

app.delete('/api/profile/skills/:id', authenticate, route(async (req, res) => {
  await database.deleteSkill(req.user.id, req.params.id);
  res.json({ success: true });
}));

app.post('/api/profile/certificates', authenticate, route(async (req, res) => {
  const { title, organization } = req.body;
  if (!title || !organization) return res.status(400).json({ error: 'Title and organization are required' });
  res.status(201).json(await database.addCertificate(req.user.id, req.body));
}));

app.delete('/api/profile/certificates/:id', authenticate, route(async (req, res) => {
  await database.deleteCertificate(req.user.id, req.params.id);
  res.json({ success: true });
}));

app.post('/api/profile/portfolio', authenticate, route(async (req, res) => {
  const { title, url } = req.body;
  if (!title || !url) return res.status(400).json({ error: 'Title and URL are required' });
  res.status(201).json(await database.addPortfolio(req.user.id, req.body));
}));

app.delete('/api/profile/portfolio/:id', authenticate, route(async (req, res) => {
  await database.deletePortfolio(req.user.id, req.params.id);
  res.json({ success: true });
}));

app.post('/api/profile/attachments', authenticate, upload.single('file'), route(async (req, res) => {
  const { relatedType, relatedId } = req.body;
  if (!req.file) return res.status(400).json({ error: 'A supported image, PDF, or Word file is required' });
  if (!['skill', 'certificate'].includes(relatedType) || !relatedId) {
    return res.status(400).json({ error: 'Attachment type and related item are required' });
  }
  const attachment = await database.addAttachment(req.user.id, {
    relatedType,
    relatedId,
    name: req.file.originalname,
    mimeType: req.file.mimetype,
    sizeBytes: req.file.size,
    buffer: req.file.buffer,
  });
  res.status(201).json(attachment);
}));

app.delete('/api/profile/attachments/:id', authenticate, route(async (req, res) => {
  await database.deleteAttachment(req.user.id, req.params.id);
  res.json({ success: true });
}));

app.get('/api/opportunities', authenticate, route(async (req, res) => {
  res.json(await database.getOpportunities(String(req.query.q || ''), req.query.type));
}));

app.post('/api/opportunities/:id/apply', authenticate, route(async (req, res) => {
  if (!(await database.getOpportunity(req.params.id))) return res.status(404).json({ error: 'Opportunity not found' });
  const application = await database.applyToOpportunity(req.user.id, req.params.id);
  if (!application) return res.status(409).json({ error: 'Application already submitted' });
  res.status(201).json({ success: true, message: 'Application submitted' });
}));

app.get('/api/matching/collaborators', authenticate, route(async (req, res) => {
  res.json(await database.getCollaborators());
}));

app.post('/api/matching/connect', authenticate, route(async (req, res) => {
  const collaborator = (await database.getCollaborators()).find((item) => item.id === req.body.collaboratorId);
  if (!collaborator) return res.status(404).json({ error: 'Collaborator not found' });
  await database.connectToCollaborator(req.user.id, req.body.collaboratorId);
  res.status(201).json({ success: true, message: 'Connection request sent' });
}));

app.get('/api/projects', authenticate, route(async (req, res) => {
  res.json(await database.getProjects());
}));

app.post('/api/projects', authenticate, route(async (req, res) => {
  const { title, description, deadline } = req.body;
  if (!title || !description || !deadline) {
    return res.status(400).json({ error: 'Title, description, and deadline are required' });
  }
  res.status(201).json(await database.createProject(req.user.id, req.body));
}));

app.delete('/api/projects/:id', authenticate, route(async (req, res) => {
  const project = await database.getProject(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (project.ownerId !== req.user.id && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Only the project owner can delete it' });
  }
  await database.deleteProject(req.params.id);
  res.json({ success: true });
}));

app.post('/api/projects/:id/team', authenticate, route(async (req, res) => {
  if (!(await database.getProject(req.params.id))) return res.status(404).json({ error: 'Project not found' });
  if (!req.body.name) return res.status(400).json({ error: 'Student name is required' });
  res.status(201).json(await database.addProjectTeamMember(req.params.id, req.body.name));
}));

app.post('/api/projects/:id/progress', authenticate, route(async (req, res) => {
  if (!(await database.getProject(req.params.id))) return res.status(404).json({ error: 'Project not found' });
  if (!req.body.description) return res.status(400).json({ error: 'Progress description is required' });
  res.status(201).json(await database.addProjectProgress(req.params.id, req.body));
}));

app.patch('/api/projects/:id/status', authenticate, route(async (req, res) => {
  if (!(await database.getProject(req.params.id))) return res.status(404).json({ error: 'Project not found' });
  if (!['Open', 'In progress', 'Completed', 'On hold'].includes(req.body.status)) {
    return res.status(400).json({ error: 'Invalid project status' });
  }
  res.json(await database.updateProjectStatus(req.params.id, req.body.status));
}));

app.post('/api/projects/:id/apply', authenticate, route(async (req, res) => {
  if (!(await database.getProject(req.params.id))) return res.status(404).json({ error: 'Project not found' });
  res.status(201).json(await database.addApplication(req.params.id, req.user.id, req.body.message));
}));

app.get('/api/projects/:id/applications', authenticate, route(async (req, res) => {
  res.json(await database.getProjectApplications(req.params.id));
}));

app.post('/api/projects/:id/invite', authenticate, route(async (req, res) => {
  if (!(await database.getProject(req.params.id))) return res.status(404).json({ error: 'Project not found' });
  const name = req.body.name || req.body.studentId;
  if (!name) return res.status(400).json({ error: 'Student name or ID is required' });
  res.status(201).json(await database.addProjectTeamMember(req.params.id, String(name)));
}));

app.get('/api/admin/opportunities', authenticate, requireAdmin, route(async (req, res) => {
  res.json(await database.getOpportunities());
}));

app.post('/api/admin/opportunities', authenticate, requireAdmin, route(async (req, res) => {
  if (!req.body.title) return res.status(400).json({ error: 'Opportunity title is required' });
  res.status(201).json(await database.createAdminOpportunity(req.body));
}));

app.delete('/api/admin/opportunities/:id', authenticate, requireAdmin, route(async (req, res) => {
  if (!(await database.getOpportunity(req.params.id))) return res.status(404).json({ error: 'Opportunity not found' });
  await database.deleteAdminOpportunity(req.params.id);
  res.json({ success: true });
}));

app.use((req, res) => res.status(404).json({ error: 'API endpoint not found' }));

app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'Database operation failed' });
});

database.initializeDatabase()
  .then(() => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`Skill Bridge API running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Database initialization failed:', error.message);
    process.exit(1);
  });
