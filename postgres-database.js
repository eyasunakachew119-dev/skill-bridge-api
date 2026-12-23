const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false,
});

function createId(prefix) {
  return `${prefix}${crypto.randomUUID()}`;
}

async function initializeDatabase() {
  const schema = fs.readFileSync(path.join(__dirname, 'postgres-schema.sql'), 'utf8');
  await pool.query(schema);

  const admin = await pool.query('SELECT id FROM users WHERE email = $1', ['admin@skillbridge.com']);
  if (admin.rowCount === 0) {
    await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4)',
      ['Admin', 'admin@skillbridge.com', bcrypt.hashSync('admin123', 10), 'admin']
    );
  }

  const opportunityCount = await pool.query('SELECT COUNT(*) AS count FROM opportunities');
  if (Number(opportunityCount.rows[0].count) === 0) {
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
        'INSERT INTO opportunities (id, title, type, location, skills, match_score, description, requirements) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [item[0], item[1], item[2], item[3], JSON.stringify(item[4]), item[5], item[6], item[7]]
      );
    }
  }

  const collaboratorCount = await pool.query('SELECT COUNT(*) AS count FROM collaborators');
  if (Number(collaboratorCount.rows[0].count) === 0) {
    const collaborators = [
      ['c1', 'Eyerus Mulatie', ['UI/UX', 'Mobile'], ['Figma', 'Photoshop'], ['Figma', 'UI/UX'], 88],
      ['c2', 'Abel Kasegn', ['AI/ML', 'Research'], ['Python', 'AI/ML'], ['Python', 'AI/ML'], 76],
      ['c3', 'Gebremariyam Ayanaw', ['Marketing', 'Design'], ['Git', 'Photoshop'], ['Git', 'Photoshop'], 71],
      ['c4', 'Hailemichael Molla', ['Web Development', 'Backend'], ['Node.js', 'JavaScript'], ['Node.js', 'Backend'], 82],
      ['c5', 'Hewan Taddele', ['Mobile Development', 'Product Design'], ['React Native', 'Figma'], ['React Native', 'Product Design'], 79],
    ];
    for (const item of collaborators) {
      await pool.query(
        'INSERT INTO collaborators (id, name, interests, skills, complementary, score) VALUES ($1,$2,$3,$4,$5,$6)',
        [item[0], item[1], JSON.stringify(item[2]), JSON.stringify(item[3]), JSON.stringify(item[4]), item[5]]
      );
    }
  }

  const projectCount = await pool.query('SELECT COUNT(*) AS count FROM projects');
  if (Number(projectCount.rows[0].count) === 0) {
    const admin = await pool.query('SELECT id FROM users WHERE email = $1', ['admin@skillbridge.com']);
    await pool.query(
      'INSERT INTO projects (id, owner_id, title, description, status, deadline, skills) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      ['p1', admin.rows[0].id, 'Skill Bridge Prototype', 'Create the minimum viable mobile experience.', 'In progress', '2026-04-28', JSON.stringify(['React Native', 'UI/UX'])]
    );
    await pool.query(
      'INSERT INTO project_progress (id, project_id, description, status) VALUES ($1,$2,$3,$4)',
      ['g1', 'p1', 'Authentication and navigation completed', 'Completed']
    );
  }
}

async function findUserByEmail(email) {
  const result = await pool.query('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  return result.rows[0] || null;
}

async function findUserById(id) {
  const result = await pool.query('SELECT * FROM users WHERE id = $1', [id]);
  return result.rows[0] || null;
}

async function createUser(name, email, passwordHash, role = 'student') {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const user = await client.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING *',
      [name, email, passwordHash, role]
    );
    await client.query(
      'INSERT INTO profiles (user_id, name, email, bio, interests, expertise) VALUES ($1,$2,$3,$4,$5,$6)',
      [user.rows[0].id, name, email, '', JSON.stringify([]), JSON.stringify([])]
    );
    await client.query('COMMIT');
    return user.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updatePassword(userId, passwordHash) {
  await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, userId]);
}

async function getProfile(userId) {
  const profile = await pool.query(
    'SELECT name, email, bio, interests, expertise FROM profiles WHERE user_id = $1',
    [userId]
  );
  if (profile.rowCount === 0) return null;
  const [skills, certificates, portfolio, attachments] = await Promise.all([
    pool.query('SELECT id, name, level, type FROM profile_skills WHERE user_id = $1 ORDER BY id', [userId]),
    pool.query('SELECT id, title, organization, date FROM certificates WHERE user_id = $1 ORDER BY id', [userId]),
    pool.query('SELECT id, title, url, description FROM portfolio WHERE user_id = $1 ORDER BY id', [userId]),
    pool.query('SELECT id, related_type AS "relatedType", related_id AS "relatedId", name, mime_type AS "mimeType", size_bytes AS "sizeBytes" FROM attachments WHERE user_id = $1', [userId]),
  ]);
  return {
    ...profile.rows[0],
    skills: skills.rows,
    certificates: certificates.rows,
    portfolio: portfolio.rows,
    attachments: attachments.rows,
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
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE profiles SET name=$1, bio=$2, interests=$3, expertise=$4 WHERE user_id=$5',
      [next.name, next.bio, JSON.stringify(next.interests), JSON.stringify(next.expertise), userId]
    );
    await client.query('UPDATE users SET name=$1 WHERE id=$2', [next.name, userId]);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  return getProfile(userId);
}

async function addSkill(userId, data) {
  const id = createId('s');
  await pool.query(
    'INSERT INTO profile_skills (id,user_id,name,level,type) VALUES ($1,$2,$3,$4,$5)',
    [id, userId, data.name, data.level || 'Beginner', data.type || 'Technical']
  );
  return (await pool.query('SELECT id,name,level,type FROM profile_skills WHERE id=$1', [id])).rows[0];
}

async function deleteSkill(userId, id) {
  await pool.query('DELETE FROM profile_skills WHERE user_id=$1 AND id=$2', [userId, id]);
}

async function addCertificate(userId, data) {
  const id = createId('c');
  const date = data.date || new Date().toISOString().split('T')[0];
  await pool.query(
    'INSERT INTO certificates (id,user_id,title,organization,date) VALUES ($1,$2,$3,$4,$5)',
    [id, userId, data.title, data.organization, date]
  );
  return (await pool.query('SELECT id,title,organization,date FROM certificates WHERE id=$1', [id])).rows[0];
}

async function deleteCertificate(userId, id) {
  await pool.query('DELETE FROM certificates WHERE user_id=$1 AND id=$2', [userId, id]);
}

async function addPortfolio(userId, data) {
  const id = createId('p');
  await pool.query(
    'INSERT INTO portfolio (id,user_id,title,url,description) VALUES ($1,$2,$3,$4,$5)',
    [id, userId, data.title, data.url, data.description || '']
  );
  return (await pool.query('SELECT id,title,url,description FROM portfolio WHERE id=$1', [id])).rows[0];
}

async function deletePortfolio(userId, id) {
  await pool.query('DELETE FROM portfolio WHERE user_id=$1 AND id=$2', [userId, id]);
}

async function addAttachment(userId, data) {
  const id = createId('a');
  await pool.query(
    'INSERT INTO attachments (id,user_id,related_type,related_id,name,mime_type,size_bytes,data) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [id, userId, data.relatedType, data.relatedId, data.name, data.mimeType, data.sizeBytes, data.buffer]
  );
  return (await pool.query(
    'SELECT id,related_type AS "relatedType",related_id AS "relatedId",name,mime_type AS "mimeType",size_bytes AS "sizeBytes" FROM attachments WHERE id=$1',
    [id]
  )).rows[0];
}

async function deleteAttachment(userId, id) {
  await pool.query('DELETE FROM attachments WHERE user_id=$1 AND id=$2', [userId, id]);
}

async function getOpportunities(query = '', type) {
  const result = await pool.query('SELECT id,title,type,location,skills,match_score AS match,description,requirements FROM opportunities ORDER BY id');
  return result.rows.filter((item) => {
    const matchesQuery = `${item.title} ${item.skills.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    return matchesQuery && (!type || type === 'All' || item.type === type);
  });
}

async function getOpportunity(id) {
  const result = await pool.query(
    'SELECT id,title,type,location,skills,match_score AS match,description,requirements FROM opportunities WHERE id=$1',
    [id]
  );
  return result.rows[0] || null;
}

async function applyToOpportunity(userId, opportunityId) {
  const existing = await pool.query(
    'SELECT id FROM applications WHERE user_id=$1 AND opportunity_id=$2',
    [userId, opportunityId]
  );
  if (existing.rowCount) return null;
  const id = createId('a');
  await pool.query(
    'INSERT INTO applications (id,user_id,opportunity_id,status) VALUES ($1,$2,$3,$4)',
    [id, userId, opportunityId, 'pending']
  );
  return { id, opportunityId, userId, status: 'pending' };
}

async function getCollaborators() {
  return (await pool.query('SELECT * FROM collaborators ORDER BY score DESC')).rows;
}

async function connectToCollaborator(userId, collaboratorId) {
  const id = createId('c');
  await pool.query(
    'INSERT INTO connections (id,user_id,collaborator_id,status) VALUES ($1,$2,$3,$4)',
    [id, userId, collaboratorId, 'pending']
  );
  return { id, userId, collaboratorId, status: 'pending' };
}

async function getProjects() {
  const projects = await pool.query('SELECT * FROM projects ORDER BY created_at DESC');
  const result = [];
  for (const project of projects.rows) {
    const [team, progress] = await Promise.all([
      pool.query('SELECT name FROM project_team WHERE project_id=$1 ORDER BY id', [project.id]),
      pool.query('SELECT id,description,status FROM project_progress WHERE project_id=$1 ORDER BY id', [project.id]),
    ]);
    result.push({
      id: project.id,
      ownerId: project.owner_id,
      title: project.title,
      description: project.description,
      status: project.status,
      deadline: project.deadline,
      skills: project.skills,
      team: team.rows.map((item) => item.name),
      progress: progress.rows,
    });
  }
  return result;
}

async function createProject(ownerId, data) {
  const id = createId('p');
  await pool.query(
    'INSERT INTO projects (id,owner_id,title,description,status,deadline,skills) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [id, ownerId, data.title, data.description, 'Open', data.deadline, JSON.stringify(data.skills || [])]
  );
  return getProject(id);
}

async function getProject(id) {
  return (await getProjects()).find((item) => item.id === id) || null;
}

async function deleteProject(id) {
  await pool.query('DELETE FROM projects WHERE id=$1', [id]);
}

async function addProjectTeamMember(projectId, name) {
  await pool.query('INSERT INTO project_team (project_id,name) VALUES ($1,$2)', [projectId, name]);
  return getProject(projectId);
}

async function addProjectProgress(projectId, data) {
  const id = createId('g');
  await pool.query(
    'INSERT INTO project_progress (id,project_id,description,status) VALUES ($1,$2,$3,$4)',
    [id, projectId, data.description, data.status || 'In progress']
  );
  return getProject(projectId);
}

async function updateProjectStatus(projectId, status) {
  await pool.query('UPDATE projects SET status=$1 WHERE id=$2', [status, projectId]);
  return getProject(projectId);
}

async function addApplication(projectId, userId, message) {
  const id = createId('a');
  await pool.query(
    'INSERT INTO applications (id,project_id,user_id,message,status) VALUES ($1,$2,$3,$4,$5)',
    [id, projectId, userId, message || '', 'pending']
  );
  return (await pool.query(
    'SELECT id,project_id AS "projectId",user_id AS "studentId",message,status FROM applications WHERE id=$1',
    [id]
  )).rows[0];
}

async function getProjectApplications(projectId) {
  return (await pool.query(
    'SELECT id,project_id AS "projectId",user_id AS "studentId",message,status FROM applications WHERE project_id=$1',
    [projectId]
  )).rows;
}

async function createAdminOpportunity(data) {
  const id = createId('o');
  await pool.query(
    'INSERT INTO opportunities (id,title,type,location,skills,match_score,description,requirements) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [id, data.title, data.type || 'Project', data.location || 'Remote', JSON.stringify(data.skills || []), 0, data.description || '', data.requirements || '']
  );
  return getOpportunity(id);
}

async function deleteAdminOpportunity(id) {
  await pool.query('DELETE FROM opportunities WHERE id=$1', [id]);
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
