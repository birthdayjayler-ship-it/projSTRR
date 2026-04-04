const http = require('http');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:P@ssw0rd1234@localhost:5432/myapp?schema=public"
    }
  }
});

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(e); }
    });
    req.on('error', reject);
  });
}

async function handleRequest(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') { res.writeHead(200); res.end(); return; }
  
  try {
    const url = req.url.split('?')[0];
    const parts = url.split('/').filter(Boolean);
    
    // Health
    if (url === '/api/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'OK', timestamp: new Date().toISOString() }));
      return;
    }
    
    // ==================== CATEGORIES ====================
    if (url === '/api/categories' && req.method === 'GET') {
      const data = await prisma.category.findMany({ orderBy: { name: 'asc' } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/categories' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.category.create({ data: { name: body.name, description: body.description } });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== DEPARTMENTS ====================
    if (url === '/api/departments' && req.method === 'GET') {
      const data = await prisma.department.findMany({ orderBy: { name: 'asc' } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/departments' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.department.create({ data: { name: body.name, description: body.description } });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== LOCATIONS ====================
    if (url === '/api/locations' && req.method === 'GET') {
      const data = await prisma.location.findMany({ orderBy: { name: 'asc' } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/locations' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.location.create({ data: { name: body.name, address: body.address } });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== EMPLOYEES ====================
    if (url === '/api/employees' && req.method === 'GET') {
      const data = await prisma.employee.findMany({ 
        include: { department: true },
        orderBy: { name: 'asc' } 
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/employees' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.employee.create({ 
        data: { 
          employeeCode: body.employeeCode,
          name: body.name, 
          email: body.email, 
          position: body.position,
          contact: body.contact,
          departmentId: body.departmentId
        } 
      });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== ASSETS ====================
    if (url === '/api/assets' && req.method === 'GET') {
      const data = await prisma.asset.findMany({ 
        include: { category: true, location: true, department: true, assignedTo: true },
        orderBy: { assetCode: 'asc' } 
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/assets' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.asset.create({ 
        data: {
          assetCode: body.assetCode,
          assetName: body.assetName,
          serialNumber: body.serialNumber,
          categoryId: body.categoryId ? parseInt(body.categoryId) : null,
          brand: body.brand,
          model: body.model,
          purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
          purchasePrice: body.purchasePrice ? parseFloat(body.purchasePrice) : null,
          warrantyExpiry: body.warrantyExpiry ? new Date(body.warrantyExpiry) : null,
          status: body.status || 'AVAILABLE',
          locationId: body.locationId ? parseInt(body.locationId) : null,
          departmentId: body.departmentId ? parseInt(body.departmentId) : null,
          assignedToId: body.assignedToId ? parseInt(body.assignedToId) : null,
          notes: body.notes
        }
      });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    // Single asset
    const assetMatch = url.match(/^\/api\/assets\/(\d+)$/);
    if (assetMatch && req.method === 'GET') {
      const id = parseInt(assetMatch[1]);
      const data = await prisma.asset.findUnique({ 
        where: { id },
        include: { category: true, location: true, department: true, assignedTo: true }
      });
      if (data) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)); }
      else { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: 'Not found' })); }
      return;
    }
    if (assetMatch && req.method === 'PUT') {
      const body = await parseBody(req);
      const id = parseInt(assetMatch[1]);
      const data = await prisma.asset.update({ 
        where: { id },
        data: {
          assetCode: body.assetCode,
          assetName: body.assetName,
          serialNumber: body.serialNumber,
          categoryId: body.categoryId ? parseInt(body.categoryId) : null,
          brand: body.brand,
          model: body.model,
          purchaseDate: body.purchaseDate ? new Date(body.purchaseDate) : null,
          purchasePrice: body.purchasePrice ? parseFloat(body.purchasePrice) : null,
          warrantyExpiry: body.warrantyExpiry ? new Date(body.warrantyExpiry) : null,
          status: body.status,
          locationId: body.locationId ? parseInt(body.locationId) : null,
          departmentId: body.departmentId ? parseInt(body.departmentId) : null,
          assignedToId: body.assignedToId ? parseInt(body.assignedToId) : null,
          notes: body.notes
        }
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (assetMatch && req.method === 'DELETE') {
      const id = parseInt(assetMatch[1]);
      await prisma.asset.delete({ where: { id } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Deleted' }));
      return;
    }
    
    // ==================== LOANS ====================
    if (url === '/api/loans' && req.method === 'GET') {
      const data = await prisma.loan.findMany({ 
        include: { asset: true, borrower: true, owner: true, fromLocation: true, toLocation: true },
        orderBy: { createdAt: 'desc' } 
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/loans' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.loan.create({
        data: {
          assetId: parseInt(body.assetId),
          loanType: body.loanType,
          borrowerId: parseInt(body.borrowerId),
          ownerId: parseInt(body.ownerId),
          fromLocationId: parseInt(body.fromLocationId),
          toLocationId: parseInt(body.toLocationId),
          toCompany: body.toCompany,
          purpose: body.purpose,
          loanDate: new Date(body.loanDate),
          expectedReturnDate: body.expectedReturnDate ? new Date(body.expectedReturnDate) : null,
          status: 'BORROWED'
        }
      });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    // Return loan
    const loanReturnMatch = url.match(/^\/api\/loans\/(\d+)\/return$/);
    if (loanReturnMatch && req.method === 'PUT') {
      const id = parseInt(loanReturnMatch[1]);
      const data = await prisma.loan.update({
        where: { id },
        data: { status: 'RETURNED', actualReturnDate: new Date() }
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== REPAIR REQUESTS ====================
    if (url === '/api/repairs' && req.method === 'GET') {
      const data = await prisma.repairRequest.findMany({ 
        include: { asset: true, requester: true, technician: true },
        orderBy: { createdAt: 'desc' } 
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    if (url === '/api/repairs' && req.method === 'POST') {
      const body = await parseBody(req);
      const data = await prisma.repairRequest.create({
        data: {
          assetId: parseInt(body.assetId),
          requesterId: parseInt(body.requesterId),
          problemDescription: body.problemDescription,
          status: 'PENDING',
          technicianId: body.technicianId ? parseInt(body.technicianId) : null,
          notes: body.notes
        }
      });
      res.writeHead(201, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    // Update repair status
    const repairMatch = url.match(/^\/api\/repairs\/(\d+)$/);
    if (repairMatch && req.method === 'PUT') {
      const body = await parseBody(req);
      const id = parseInt(repairMatch[1]);
      const data = await prisma.repairRequest.update({
        where: { id },
        data: {
          status: body.status,
          technicianId: body.technicianId ? parseInt(body.technicianId) : null,
          cost: body.cost ? parseFloat(body.cost) : null,
          completedDate: body.completedDate ? new Date(body.completedDate) : null,
          notes: body.notes
        }
      });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
      return;
    }
    
    // ==================== STATS ====================
    if (url === '/api/stats' && req.method === 'GET') {
      const [totalAssets, totalEmployees, totalLoans, totalRepairs] = await Promise.all([
        prisma.asset.count(),
        prisma.employee.count(),
        prisma.loan.count(),
        prisma.repairRequest.count()
      ]);
      const availableAssets = await prisma.asset.count({ where: { status: 'AVAILABLE' } });
      const onLoanAssets = await prisma.asset.count({ where: { status: 'ON_LOAN' } });
      const underRepairAssets = await prisma.asset.count({ where: { status: 'UNDER_REPAIR' } });
      
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        totalAssets, availableAssets, onLoanAssets, underRepairAssets,
        totalEmployees, totalLoans, totalRepairs
      }));
      return;
    }
    
    // 404
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found', url }));
    
  } catch (error) {
    console.error(error);
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: error.message }));
  }
}

const server = http.createServer(handleRequest);
server.listen(3000, '0.0.0.0', () => {
  console.log('API Server running on port 3000');
});
