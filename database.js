const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

const config = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'skill_bridge',
  waitForConnections: true,
  connectionLimit: 10,
  multipleStatements: true,
};

let pool;

function createId(prefix) {
  return `${prefix}${crypto.randomUUID()}`;
}

function parseJson(value, fallback = []) {
  if (Array.isArray(value)) return value;
  try {
    return value ? JSON.parse(value) : fallback;
  } catch {
    return fallback;
  }
}

async function initializeDatabase() {
  const bootstrap = await mysql.createConnection({
    host: config.host,
    port: config.port,
    user: config.user,
    password: config.password,
    multipleStatements: true,
  });
  await bootstrap.query('CREATE DATABASE IF NOT EXISTS skill_bridge CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
  await bootstrap.end();

  pool = mysql.createPool(config);
  const schema = fs.readFileSync(path.join(__dirname, 'mysql-schema.sql'), 'utf8');
  const connection = await pool.getConnection();
  try {
    await connection.query(schema);
  } finally {
    connection.release();
  }

  const [adminRows] = await pool.query('SELECT id FROM users WHERE email = ?', ['admin@skillbridge.com']);
  if (adminRows.length === 0) {
    await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      ['Admin', 'admin@skillbridge.com', bcrypt.hashSync('admin123', 10), 'admin']
    );
  }

  const [[opportunityCount]] = await pool.query('SELECT COUNT(*) AS count FROM opportunities');
  if (opportunityCount.count === 0) {
    const opportunities = [
      ['o1', 'University Digital Library Mobile App', 'Project', 'Hybrid', ['React Native', 'Node.js', 'UI/UX'], 92, 'Build a mobile library system for Ethiopian university students to search books, reserve resources, and access e-learning materials.', 'React Native, API integration, and basic UI/UX design.'],
      ['o2', 'Campus Events and Student Services Platform', 'Project', 'On-site', ['React Native', 'Figma', 'JavaScript'], 84, 'Create a campus platform for club events, academic announcements, rooms, and student support services.', 'Mobile development, UI/UX design, and teamwork.'],
      ['o3', 'Ethiopian Agricultural Market Price App', 'Project', 'Hybrid', ['React Native', 'Python', 'API Integration'], 78, 'Develop a mobile app that presents local market prices and helps university agriculture students connect data to farmers.', 'Basic Python, API integration, and mobile UI development.'],
      ['o4', 'University-Industry Software Internship', 'Internship', 'Hybrid', ['React Native', 'Git', 'Teamwork'], 81, 'Join a university-industry team to develop a real mobile solution for Ethiopian students and local organizations.', 'JavaScript fundamentals, Git, communication, and willingness to learn.'],
      ['o5', 'Ethiopian Tourism and Culture Digital Internship', 'Internship', 'On-site', ['Figma', 'UI/UX', 'Content Design'], 86, 'Design a digital guide for Ethiopian cultural sites, local languages, and university tourism projects.', 'UI/UX design, research, and English or Amharic content skills.'],
      ['o6', 'Public Health Data Internship', 'Internship', 'On-site', ['Python', 'Data Analysis', 'Excel'], 74, 'Support a university health project by cleaning datasets and creating useful visual summaries for community health work.', 'Basic Python or Excel, data analysis, and attention to detail.'],
      ['o7', 'Amharic AI and Language Processing Workshop', 'Skill activity', 'Remote', ['Python', 'AI/ML', 'NLP'], 88, 'Learn to prepare Amharic text data and build basic natural-language-processing exercises with university peers.', 'Python basics and interest in Ethiopian languages and AI.'],
      ['o8', 'Digital Literacy and Coding Bootcamp', 'Skill activity', 'On-site', ['JavaScript', 'Git', 'Problem Solving'], 90, 'A practical coding bootcamp for Ethiopian university students covering Git, JavaScript, and collaborative projects.', 'No advanced experience required; basic computer literacy is enough.'],
      ['o9', 'Ethiopian University Innovation Challenge', 'Skill activity', 'Hybrid', ['Design Thinking', 'Presentation', 'Teamwork'], 83, 'Work in a multidisciplinary team to identify a university or community challenge and prototype a practical solution.', 'Creativity, teamwork, presentation skills, and willingness to collaborate.'],
    ];
    for (const item of opportunities) {
      await pool.query(
        'INSERT INTO opportunities (id, title, type, location, skills, match_score, description, requirements) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [item[0], item[1], item[2], item[3], JSON.stringify(item[4]), item[5], item[6], item[7]]
      );
    }
  }

  const [[collaboratorCount]] = await pool.query('SELECT COUNT(*) AS count FROM collaborators');
  if (collaboratorCount.count === 0) {
    const collaborators = [
      ['c1', 'Eyerus Mulatie', ['UI/UX', 'Mobile'], ['Figma', 'Photoshop'], ['Figma', 'UI/UX'], 88],
      ['c2', 'Abel Kasegn', ['AI/ML', 'Research'], ['Python', 'AI/ML'], ['Python', 'AI/ML'], 76],
      ['c3', 'Gebremariyam Ayanaw', ['Marketing', 'Design'], ['Git', 'Photoshop'], ['Git', 'Photoshop'], 71],
      ['c4', 'Hailemichael Molla', ['Web Development', 'Backend'], ['Node.js', 'JavaScript'], ['Node.js', 'Backend'], 82],
      ['c5', 'Hewan Taddele', ['Mobile Development', 'Product Design'], ['React Native', 'Figma'], ['React Native', 'Product Design'], 79],
    ];
    for (const item of collaborators) {
      await pool.query(
        'INSERT INTO collaborators (id, name, interests, skills, complementary, score) VALUES (?, ?, ?, ?, ?, ?)',
        [item[0], item[1], JSON.stringify(item[2]), JSON.stringify(item[3]), JSON.stringify(item[4]), item[5]]
      );
    }
  }

  const [[projectCount]] = await pool.query('SELECT COUNT(*) AS count FROM projects');
  if (projectCount.count === 0) {
    const [[admin]] = await pool.query('SELECT id FROM users WHERE email = ?', ['admin@skillbridge.com']);
    await pool.query(
      'INSERT INTO projects (id, owner_id, title, description, status, deadline, skills) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['p1', admin.id, 'Skill Bridge Prototype', 'Create the minimum viable mobile experience.', 'In progress', '2026-04-28', JSON.stringify(['React Native', 'UI/UX'])]
    );
    await pool.query(
      'INSERT INTO project_progress (id, project_id, description, status) VALUES (?, ?, ?, ?)',
      ['g1', 'p1', 'Authentication and navigation completed', 'Completed']
    );
  }
}

async function findUserByEmail(email) {
  const [rows] = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [email]);
  return rows[0] || null;
}

async function findUserById(id) {
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
  return rows[0] || null;
}

async function createUser(name, email, passwordHash, role = 'student') {
  const [result] = await pool.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
    [name, email, passwordHash, role]
  );
  await pool.query(
    'INSERT INTO profiles (user_id, name, email, bio, interests, expertise) VALUES (?, ?, ?, ?, ?, ?)',
    [result.insertId, name, email, '', JSON.stringify([]), JSON.stringify([])]
  );
  return findUserById(result.insertId);
}

async function updatePassword(userId, passwordHash) {
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
}

async function getProfile(userId) {
  const [rows] = await pool.query(
    'SELECT name, email, bio, interests, expertise FROM profiles WHERE user_id = ?',
    [userId]
  );
  if (!rows[0]) return null;
  const [skills] = await pool.query('SELECT id, name, level, type FROM profile_skills WHERE user_id = ?', [userId]);
  const [certificates] = await pool.query('SELECT id, title, organization, date FROM certificates WHERE user_id = ?', [userId]);
  const [portfolio] = await pool.query('SELECT id, title, url, description FROM portfolio WHERE user_id = ?', [userId]);
  const [attachments] = await pool.query(
    'SELECT id, related_type AS relatedType, related_id AS relatedId, name, mime_type AS mimeType, size_bytes AS sizeBytes FROM attachments WHERE user_id = ?',
    [userId]
  );
  return {
    ...rows[0],
    interests: parseJson(rows[0].interests),
    expertise: parseJson(rows[0].expertise),
    skills,
    certificates,
    portfolio,
    attachments,
  };
}

async function updateProfile(userId, data) {
  const current = await getProfile(userId);
  const next = {
    name: data.name !== undefined ? data.name : current.name,
    bio: data.bio !== undefined ? data.bio : current.bio,
    interests: data.interests !== undefined ? data.interests : current.interests,
    expertise: data.expertise !== undefined ? data.expertise : current.expertise,
  };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.query(
      'UPDATE profiles SET name = ?, bio = ?, interests = ?, expertise = ? WHERE user_id = ?',
      [next.name, next.bio, JSON.stringify(next.interests), JSON.stringify(next.expertise), userId]
    );
    await connection.query('UPDATE users SET name = ? WHERE id = ?', [next.name, userId]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return getProfile(userId);
}

async function addSkill(userId, data) {
  const id = createId('s');
  await pool.query(
    'INSERT INTO profile_skills (id, user_id, name, level, type) VALUES (?, ?, ?, ?, ?)',
    [id, userId, data.name, data.level || 'Beginner', data.type || 'Technical']
  );
  const [rows] = await pool.query('SELECT id, name, level, type FROM profile_skills WHERE id = ?', [id]);
  return rows[0];
}

async function deleteSkill(userId, id) {
  await pool.query('DELETE FROM profile_skills WHERE user_id = ? AND id = ?', [userId, id]);
}

async function addCertificate(userId, data) {
  const id = createId('c');
  const date = data.date || new Date().toISOString().split('T')[0];
  await pool.query(
    'INSERT INTO certificates (id, user_id, title, organization, date) VALUES (?, ?, ?, ?, ?)',
    [id, userId, data.title, data.organization, date]
  );
  const [rows] = await pool.query('SELECT id, title, organization, date FROM certificates WHERE id = ?', [id]);
  return rows[0];
}

async function deleteCertificate(userId, id) {
  await pool.query('DELETE FROM certificates WHERE user_id = ? AND id = ?', [userId, id]);
}

async function addPortfolio(userId, data) {
  const id = createId('p');
  await pool.query(
    'INSERT INTO portfolio (id, user_id, title, url, description) VALUES (?, ?, ?, ?, ?)',
    [id, userId, data.title, data.url, data.description || '']
  );
  const [rows] = await pool.query('SELECT id, title, url, description FROM portfolio WHERE id = ?', [id]);
  return rows[0];
}

async function deletePortfolio(userId, id) {
  await pool.query('DELETE FROM portfolio WHERE user_id = ? AND id = ?', [userId, id]);
}

async function addAttachment(userId, data) {
  const id = createId('a');
  await pool.query(
    'INSERT INTO attachments (id, user_id, related_type, related_id, name, mime_type, size_bytes, data) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, userId, data.relatedType, data.relatedId, data.name, data.mimeType, data.sizeBytes, data.buffer]
  );
  const [rows] = await pool.query(
    'SELECT id, related_type AS relatedType, related_id AS relatedId, name, mime_type AS mimeType, size_bytes AS sizeBytes FROM attachments WHERE id = ?',
    [id]
  );
  return rows[0];
}

async function deleteAttachment(userId, id) {
  await pool.query('DELETE FROM attachments WHERE user_id = ? AND id = ?', [userId, id]);
}

async function getOpportunities(query = '', type) {
  const [rows] = await pool.query('SELECT id, title, type, location, skills, match_score AS matchScore, description, requirements FROM opportunities ORDER BY id');
  return rows.map((item) => ({
    ...item,
    match: item.matchScore,
    skills: parseJson(item.skills),
  })).filter((item) => {
    const matchesQuery = `${item.title} ${item.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (!type || type === 'All' || item.type === type);
  }).map(({ matchScore, ...item }) => item);
}

async function getOpportunity(id) {
  const [rows] = await pool.query(
    'SELECT id, title, type, location, skills, match_score AS matchScore, description, requirements FROM opportunities WHERE id = ?',
    [id]
  );
  if (!rows[0]) return null;
  return { ...rows[0], match: rows[0].matchScore, skills: parseJson(rows[0].skills) };
}

async function applyToOpportunity(userId, opportunityId) {
  const [existing] = await pool.query(
    'SELECT id FROM applications WHERE user_id = ? AND opportunity_id = ?',
    [userId, opportunityId]
  );
  if (existing.length) return null;
  const id = createId('a');
  await pool.query(
    'INSERT INTO applications (id, user_id, opportunity_id, message, status) VALUES (?, ?, ?, ?, ?)',
    [id, userId, opportunityId, '', 'pending']
  );
  return { id, opportunityId, userId, status: 'pending' };
}

async function getCollaborators() {
  const [rows] = await pool.query('SELECT * FROM collaborators ORDER BY score DESC');
  return rows.map((item) => ({
    ...item,
    interests: parseJson(item.interests),
    skills: parseJson(item.skills),
    complementary: parseJson(item.complementary),
  }));
}

async function connectToCollaborator(userId, collaboratorId) {
  const id = createId('c');
  await pool.query(
    'INSERT INTO connections (id, user_id, collaborator_id, status) VALUES (?, ?, ?, ?)',
    [id, userId, collaboratorId, 'pending']
  );
  return { id, userId, collaboratorId, status: 'pending' };
}

async function getProjects() {
  const [projects] = await pool.query('SELECT * FROM projects ORDER BY created_at DESC');
  const result = [];
  for (const project of projects) {
    const [team] = await pool.query('SELECT name FROM project_team WHERE project_id = ? ORDER BY id', [project.id]);
    const [progress] = await pool.query('SELECT id, description, status FROM project_progress WHERE project_id = ? ORDER BY id', [project.id]);
    result.push({
      id: project.id,
      ownerId: project.owner_id,
      title: project.title,
      description: project.description,
      status: project.status,
      deadline: project.deadline,
      skills: parseJson(project.skills),
      team: team.map((item) => item.name),
      progress,
    });
  }
  return result;
}

async function createProject(ownerId, data) {
  const id = createId('p');
  await pool.query(
    'INSERT INTO projects (id, owner_id, title, description, status, deadline, skills) VALUES (?, ?, ?, ?, ?, ?, ?)',
    [id, ownerId, data.title, data.description, 'Open', data.deadline, JSON.stringify(data.skills || [])]
  );
  return getProject(id);
}

async function getProject(id) {
  const projects = await getProjects();
  return projects.find((item) => item.id === id) || null;
}

async function deleteProject(id) {
  await pool.query('DELETE FROM projects WHERE id = ?', [id]);
}

async function addProjectTeamMember(projectId, name) {
  await pool.query('INSERT INTO project_team (project_id, name) VALUES (?, ?)', [projectId, name]);
  return getProject(projectId);
}

async function addProjectProgress(projectId, data) {
  const id = createId('g');
  await pool.query(
    'INSERT INTO project_progress (id, project_id, description, status) VALUES (?, ?, ?, ?)',
    [id, projectId, data.description, data.status || 'In progress']
  );
  return getProject(projectId);
}

async function updateProjectStatus(projectId, status) {
  await pool.query('UPDATE projects SET status = ? WHERE id = ?', [status, projectId]);
  return getProject(projectId);
}

async function addApplication(projectId, userId, message) {
  const id = createId('a');
  await pool.query(
    'INSERT INTO applications (id, project_id, user_id, message, status) VALUES (?, ?, ?, ?, ?)',
    [id, projectId, userId, message || '', 'pending']
  );
  const [rows] = await pool.query(
    'SELECT id, project_id AS projectId, user_id AS studentId, message, status FROM applications WHERE id = ?',
    [id]
  );
  return rows[0];
}

async function getProjectApplications(projectId) {
  const [rows] = await pool.query(
    'SELECT id, project_id AS projectId, user_id AS studentId, message, status FROM applications WHERE project_id = ?',
    [projectId]
  );
  return rows;
}

async function createAdminOpportunity(data) {
  const id = createId('o');
  await pool.query(
    'INSERT INTO opportunities (id, title, type, location, skills, match_score, description, requirements) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    [id, data.title, data.type || 'Project', data.location || 'Remote', JSON.stringify(data.skills || []), 0, data.description || '', data.requirements || '']
  );
  return getOpportunity(id);
}

async function deleteAdminOpportunity(id) {
  await pool.query('DELETE FROM opportunities WHERE id = ?', [id]);
}

module.exports = {
  initializeDatabase,
  findUserByEmail,
  findUserById,
  createUser,
  updatePassword,
  getProfile,
  updateProfile,
  addSkill,
  deleteSkill,
  addCertificate,
  deleteCertificate,
  addPortfolio,
  deletePortfolio,
  addAttachment,
  deleteAttachment,
  getOpportunities,
  getOpportunity,
  applyToOpportunity,
  getCollaborators,
  connectToCollaborator,
  getProjects,
  createProject,
  getProject,
  deleteProject,
  addProjectTeamMember,
  addProjectProgress,
  updateProjectStatus,
  addApplication,
  getProjectApplications,
  createAdminOpportunity,
  deleteAdminOpportunity,
};
