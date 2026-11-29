// Fixture do modo arquivo para os testes funcionais: cria um DATA_DIR temporário com ONG aprovada,
// pets disponíveis, um pet oculto e um adotado. Nunca toca em data/ nem no .env.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const ONG_EMAIL = 'ong.aprovada@teste.local';
const ONG_PASSWORD = 'senha-ong-123';
const ONG_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_EMAIL = 'admin.funcional@teste.local';
const ADMIN_PASSWORD = 'senha-admin-123';
const ADMIN_ID = '33333333-3333-4333-8333-333333333333';

const hash = (password) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString('hex')}`;
};

const pet = (id, extra) => ({
  id, createdAt: new Date(Date.now() - Number(id.slice(-2)) * 1000).toISOString(), ngoId: ONG_ID,
  breed: 'SRD', description: 'Pet de teste funcional, dócil e brincalhão.', photoUrl: '', vaccinated: true, neutered: false, dewormed: true,
  status: 'available', ...extra,
});

function createFixture() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'adotapet-func-'));
  const db = {
    ngo_requests: [{
      id: ONG_ID, createdAt: new Date().toISOString(), name: 'Abrigo Esperança Teste', email: ONG_EMAIL,
      phone: '(11)91234-5678', cnpj: '', city: 'São Paulo', address: 'Rua das Flores, 10', about: 'ONG de teste.',
      status: 'approved', latitude: -23.55, longitude: -46.63, passwordHash: hash(ONG_PASSWORD),
    }],
    users: [], user_sessions: [], ngo_sessions: [], admin_sessions: [],
    admins: [{ id: ADMIN_ID, name: 'Admin Funcional', email: ADMIN_EMAIL, passwordHash: hash(ADMIN_PASSWORD), createdAt: new Date().toISOString() }],
    reports: [], pets: [
      pet('22222222-2222-4222-8222-222222222201', { name: 'Rex', species: 'Cachorro', sex: 'Macho', size: 'Grande', ageMonths: 24, breed: 'Vira-lata' }),
      pet('22222222-2222-4222-8222-222222222202', { name: 'Mia', species: 'Gato', sex: 'Fêmea', size: 'Pequeno', ageMonths: 6, neutered: true }),
      pet('22222222-2222-4222-8222-222222222203', { name: 'Bolinha', species: 'Coelho', sex: 'Macho', size: 'Pequeno', ageMonths: 12, vaccinated: false }),
      pet('22222222-2222-4222-8222-222222222204', { name: 'Oculto', species: 'Cachorro', sex: 'Fêmea', size: 'Médio', ageMonths: 36, status: 'hidden' }),
      pet('22222222-2222-4222-8222-222222222205', { name: 'Adotado', species: 'Gato', sex: 'Macho', size: 'Pequeno', ageMonths: 48, status: 'adopted' }),
    ],
    adoption_requests: [], donations: [],
  };
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify(db, null, 2));
  return { dataDir, ONG_EMAIL, ONG_PASSWORD, ONG_ID, ADMIN_EMAIL, ADMIN_PASSWORD };
}

module.exports = { createFixture, ONG_EMAIL, ONG_PASSWORD, ONG_ID, ADMIN_EMAIL, ADMIN_PASSWORD };
