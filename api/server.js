const http = require('http');
const url = require('url');
const fs = require('fs');
const multer = require('multer');
const upload = multer({ dest: uploadsDir });
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const nodemailer = require('nodemailer');

// Email configuration
const emailConfig = {
  user: 'admin@strr.co.th',
  pass: 'gfbg vuqv pnuf emoc'
};

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: {
    user: emailConfig.user,
    pass: emailConfig.pass
  }
});

async function sendEmail(to, subject, html) {
  try {
    await transporter.sendMail({
      from: '"STRR Asset Management" <' + emailConfig.user + '>',
      to: to,
      subject: subject,
      html: html
    });
    console.log('Email sent to:', to);
    return true;
  } catch (e) {
    console.error('Email error:', e.message);
    return false;
  }
}
// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const bcrypt = require('bcryptjs');

const XLSX = require('xlsx');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:P@ssw0rd1234@localhost:5432/myapp?schema=public"
    }
  }
});

const users = {};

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

function sendJSON(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

function authenticate(req) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (token && users[token]) {
    return users[token];
  }
  return null;
}

async function handleRequest(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }
  
  try {
    const parsedUrl = url.parse(req.url, true);
    const pathname = parsedUrl.pathname;
    const method = req.method;
    
    // ============ AUTH ============
    if (pathname === '/api/login' && method === 'POST') {
      const { username, password } = await parseBody(req);
      const user = await prisma.user.findUnique({
        where: { username },
        include: { employee: true }
      });
      if (user && await bcrypt.compare(password, user.password)) {
        const token = Buffer.from(`${user.id}-${Date.now()}`).toString('base64');
        users[token] = { ...user, password: undefined };
        sendJSON(res, 200, { token, user: { ...user, password: undefined } });
      } else {
        sendJSON(res, 401, { error: 'Invalid credentials' });
      }
      return;
    }
    
    if (pathname === '/api/me' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      sendJSON(res, 200, { user });
      return;
    }
    
    // ============ PROFILE ============
    if (pathname === '/api/profile' && method === 'PUT') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const body = await parseBody(req);
      const updateData = {};
      
      if (body.currentPassword && body.newPassword) {
        const userRecord = await prisma.user.findUnique({ where: { id: user.id } });
        if (await bcrypt.compare(body.currentPassword, userRecord.password)) {
          updateData.password = await bcrypt.hash(body.newPassword, 10);
        } else {
          sendJSON(res, 400, { error: 'Current password incorrect' }); return;
        }
      }
      
      if (body.name && user.employeeId) {
        await prisma.employee.update({
          where: { id: user.employeeId },
          data: { name: body.name }
        });
      }
      
      if (Object.keys(updateData).length > 0) {
        await prisma.user.update({
          where: { id: user.id },
          data: updateData
        });
      }
      
      const updatedUser = await prisma.user.findUnique({
        where: { id: user.id },
        include: { employee: true }
      });
      sendJSON(res, 200, { ...updatedUser, password: undefined });
      return;
    }
    
    // ============ HEALTH ============
    if (pathname === '/api/health' && method === 'GET') {
      sendJSON(res, 200, { status: 'OK', timestamp: new Date().toISOString() });
      return;
    }
    
    // ============ STATS ============
    if (pathname === '/api/stats' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      // Basic counts
      const [categories, departments, locations, employees, assets, loans, serviceRequests] = await Promise.all([
        prisma.category.count(),
        prisma.department.count(),
        prisma.location.count(),
        prisma.employee.count(),
        prisma.asset.count(),
        prisma.loan.count(),
        prisma.serviceRequest.count()
      ]);
      
      // Assets by status
      const [availableAssets, onLoanAssets, underRepairAssets, retiredAssets, 
             transferredAssets, soldAssets, lostAssets, damagedAssets, 
             underReviewAssets, notFoundAssets] = await Promise.all([
        prisma.asset.count({ where: { status: 'AVAILABLE' } }),
        prisma.asset.count({ where: { status: 'ON_LOAN' } }),
        prisma.asset.count({ where: { status: 'UNDER_REPAIR' } }),
        prisma.asset.count({ where: { status: 'RETIRED' } }),
        prisma.asset.count({ where: { status: 'TRANSFERRED' } }),
        prisma.asset.count({ where: { status: 'SOLD' } }),
        prisma.asset.count({ where: { status: 'LOST' } }),
        prisma.asset.count({ where: { status: 'DAMAGED' } }),
        prisma.asset.count({ where: { status: 'UNDER_REVIEW' } }),
        prisma.asset.count({ where: { status: 'NOT_FOUND' } })
      ]);
      
      // Assets without assignedTo
      const unassignedAssets = await prisma.asset.count({ where: { assignedToId: null } });
      
      // Assets by category
      const assetsByCategory = await prisma.asset.groupBy({
        by: ['categoryId'],
        _count: { id: true }
      });
      const categoryNames = await prisma.category.findMany({ select: { id: true, name: true } });
      const categoryMap = {};
      categoryNames.forEach(c => categoryMap[c.id] = c.name);
      const assetsByCategoryDetailed = assetsByCategory.map(a => ({
        categoryId: a.categoryId,
        categoryName: categoryMap[a.categoryId] || 'ไม่ระบุ',
        count: a._count.id
      }));
      
      // Assets by company
      const assetsByCompany = await prisma.asset.groupBy({
        by: ['company'],
        _count: { id: true }
      });
      
      // Service Requests
      const pendingService = await prisma.serviceRequest.count({ where: { status: 'PENDING' } });
      const waitingApprovalService = await prisma.serviceRequest.count({ where: { status: 'WAITING_APPROVAL' } });
      const inProgressService = await prisma.serviceRequest.count({ where: { status: 'IN_PROGRESS' } });
      const completedService = await prisma.serviceRequest.count({ where: { status: 'COMPLETED' } });
      
      // Loans
      const activeLoans = await prisma.loan.count({ where: { status: 'BORROWED' } });
      const overdueLoans = await prisma.loan.count({ where: { status: 'OVERDUE' } });
      
      // Top locations by asset count
      const assetsByLocation = await prisma.asset.groupBy({
        by: ['locationId'],
        _count: { id: true },
        orderBy: { _count: { id: 'desc' } },
        take: 5
      });
      const locationNames = await prisma.location.findMany({ select: { id: true, name: true } });
      const locationMap = {};
      locationNames.forEach(l => locationMap[l.id] = l.name);
      const topLocations = assetsByLocation.map(a => ({
        locationId: a.locationId,
        locationName: locationMap[a.locationId] || 'ไม่ระบุ',
        count: a._count.id
      }));
      
      sendJSON(res, 200, {
        // Basic counts
        categories, departments, locations, employees,
        assets, unassignedAssets,
        loans, serviceRequests,
        
        // Assets by status
        assetsByStatus: {
          available: availableAssets,
          onLoan: onLoanAssets,
          underRepair: underRepairAssets,
          retired: retiredAssets,
          transferred: transferredAssets,
          sold: soldAssets,
          lost: lostAssets,
          damaged: damagedAssets,
          underReview: underReviewAssets,
          notFound: notFoundAssets
        },
        
        // Assets by category
        assetsByCategory: assetsByCategoryDetailed,
        
        // Assets by company
        assetsByCompany: assetsByCompany.map(a => ({
          company: a.company || 'ไม่ระบุ',
          count: a._count.id
        })),
        
        // Top locations
        topLocations,
        
        // Loans
        activeLoans, overdueLoans,
        
        // Service Requests
        pendingService, waitingApprovalService, inProgressService, completedService
      });
      return;
    }
    
    // ============ CATEGORIES ============
    if (pathname === '/api/categories' && method === 'GET') {
      const data = await prisma.category.findMany({ orderBy: { name: 'asc' } });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname === '/api/categories' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const { name, description } = await parseBody(req);
      const data = await prisma.category.create({ data: { name, description } });
      sendJSON(res, 201, data);
      return;
    }
    if (pathname.match(/^\/api\/categories\/(\d+)$/) && method === 'PUT') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(pathname.match(/^\/api\/categories\/(\d+)$/)[1]);
      const { name, description } = await parseBody(req);
      const data = await prisma.category.update({ where: { id }, data: { name, description } });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname.match(/^\/api\/categories\/(\d+)$/) && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(pathname.match(/^\/api\/categories\/(\d+)$/)[1]);
      await prisma.category.delete({ where: { id } });
      sendJSON(res, 200, { message: 'Deleted' });
      return;
    }
    
    // ============ DEPARTMENTS ============
    if (pathname === '/api/departments' && method === 'GET') {
      const data = await prisma.department.findMany({ orderBy: { name: 'asc' } });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname === '/api/departments' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const { name, description } = await parseBody(req);
      const data = await prisma.department.create({ data: { name, description } });
      sendJSON(res, 201, data);
      return;
    }
    
    // ============ LOCATIONS ============
    if (pathname === '/api/locations' && method === 'GET') {
      const data = await prisma.location.findMany({ orderBy: { name: 'asc' } });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname === '/api/locations' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const { name, address } = await parseBody(req);
      const data = await prisma.location.create({ data: { name, address } });
      sendJSON(res, 201, data);
      return;
    }
    
    // Update location
    const locMatch = pathname.match(/^\/api\/locations\/(\d+)$/);
    if (locMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(locMatch[1]);
      const { name, address } = await parseBody(req);
      const data = await prisma.location.update({
        where: { id },
        data: { name, address }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // Delete location
    if (locMatch && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(locMatch[1]);
      await prisma.location.delete({ where: { id } });
      sendJSON(res, 200, { success: true });
      return;
    }
    
    // ============ EMPLOYEES ============
    if (pathname === '/api/employees' && method === 'GET') {
      const data = await prisma.employee.findMany({
        include: { department: true, user: true, assetsAssigned: { select: { id: true, assetCode: true, assetName: true, status: true } } },
        orderBy: { name: 'asc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname === '/api/employees' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const body = await parseBody(req);
      const data = await prisma.employee.create({
        data: {
          employeeCode: body.employeeCode,
          name: body.name,
          email: body.email,
          position: body.position,
          contact: body.contact,
          departmentId: body.departmentId ? parseInt(body.departmentId) : null
        }
      });
      sendJSON(res, 201, data);
      return;
    }
    
    // Update employee
    const empMatch = pathname.match(/^\/api\/employees\/(\d+)$/);
    if (empMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      const id = parseInt(empMatch[1]);
      const body = await parseBody(req);
      const data = await prisma.employee.update({
        where: { id },
        data: {
          name: body.name,
          position: body.position,
          contact: body.contact,
          departmentId: body.departmentId ? parseInt(body.departmentId) : null
        }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // Delete employee
    if (empMatch && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(empMatch[1]);
      await prisma.employee.delete({ where: { id } });
      sendJSON(res, 200, { success: true });
      return;
    }
    
    // ============ ASSETS ============
    if (pathname === '/api/assets' && method === 'GET') {
      const { category, department, status, search } = parsedUrl.query;
      const where = {};
      if (category) where.categoryId = parseInt(category);
      if (department) where.departmentId = parseInt(department);
      if (status) where.status = status;
      if (search) {
        where.OR = [
          { assetCode: { contains: search } },
          { assetName: { contains: search } },
          { serialNumber: { contains: search } }
        ];
      }
      const data = await prisma.asset.findMany({
        where,
        include: { category: true, location: true, department: true, assignedTo: true },
        orderBy: { assetCode: 'asc' }
      });
      sendJSON(res, 200, data);
      return;
    }

    // ============ IMPORT TEMPLATE ============
    if (pathname === '/api/import/template' && method === 'GET') {
      // Create workbook with 2 sheets: STTR and LCB
      const workbook = XLSX.utils.book_new();
      
      // STRR Sheet columns
      const sttrData = [
        ['รหัสทรัพย์สิน', 'ชื่อทรัพย์สิน', 'ประเภททรัพย์สิน', 'รหัสแผนกในระบบ', 'ตำแหน่งจัดเก็บ', 'สถานะ', 'รหัสเครื่อง', 'ยี่ห้อ', 'ราคาซื้อทรัพย์สิน', 'วันที่ซื้อ (ค.ศ.)', 'เลขที่ใบสั่งซื้อ', 'Mango', 'บริษัท', 'พนักงานผู้ถือครอง', 'เลขที่โครงการ'],
        ['ASSET001', 'คอมพิวเตอร์โน้ตบุ๊ก', 'อุปกรณ์ IT', 'แผนก IT', 'อาคาร A ชั้น 1', 'พร้อมใช้', 'SN123456', 'Dell', '25000', '2024-01-15', 'PO001', 'ลงแล้ว', 'STRR', 'นายสมชาย', 'PRJ001'],
      ];
      
      // LCBSTRR Sheet columns
      const lcbData = [
        ['รหัสทรัพย์สิน', 'ชื่อทรัพย์สิน', 'ประเภททรัพย์สิน', 'รหัสแผนกในระบบ', 'ตำแหน่งจัดเก็บ', 'สถานะ', 'รหัสเครื่อง', 'ยี่ห้อ', 'ราคาซื้อทรัพย์สิน', 'วันที่ซื้อ (ค.ศ.)', 'เลขที่ใบสั่งซื้อ', 'Mango', 'บริษัท', 'พนักงานผู้ถือครอง', 'เลขที่โครงการ'],
        ['ASSET101', 'เครื่องพิมพ์', 'อุปกรณ์สำนักงาน', 'แผนกบัญชี', 'อาคาร B ชั้น 2', 'พร้อมใช้', 'PR789012', 'HP', '15000', '2024-02-20', 'PO002', 'ยังไม่ลง', 'LCBSTRR', 'นางสาวสมหญิง', 'PRJ002'],
      ];
      
      const sttrSheet = XLSX.utils.aoa_to_sheet(sttrData);
      const lcbSheet = XLSX.utils.aoa_to_sheet(lcbData);
      
      XLSX.utils.book_append_sheet(workbook, sttrSheet, 'STRR');
      XLSX.utils.book_append_sheet(workbook, lcbSheet, 'LCBSTRR');
      
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
      
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=" asset_import_template.xlsx"');
      res.end(buffer);
      return;
    }

    // ============ IMPORT ASSETS (JSON rows) ============
    if (pathname === '/api/import/assets' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      
      const { rows } = await parseBody(req);
      if (!rows || !Array.isArray(rows)) {
        sendJSON(res, 400, { error: 'Invalid data format' }); return;
      }
      
      if (rows.length === 0) {
        sendJSON(res, 400, { error: 'No data rows' }); return;
      }
      
      // Map Thai headers to field names
      const headerMap = {
        'รหัสทรัพย์สิน': 'assetCode',
        'ชื่อทรัพย์สิน': 'assetName',
        'ประเภททรัพย์สิน': 'category',
        'รหัสแผนกในระบบ': 'department',
        'ตำแหน่งจัดเก็บ': 'location',
        'สถานะ': 'status',
        'รหัสเครื่อง': 'serialNumber',
        'ยี่ห้อ': 'brand',
        'ราคาซื้อทรัพย์สิน': 'purchasePrice',
        'วันที่ซื้อ (ค.ศ.)': 'purchaseDate',
        'เลขที่ใบสั่งซื้อ': 'poNo',
        'Mango': 'mangoStatus',
        'บริษัท': 'company',
        'พนักงานผู้ถือครอง': 'assignedTo',
        'เลขที่โครงการ': 'projectNo'
      };
      
      const results = { created: 0, skipped: 0, errors: [] };
      
      // Process rows (frontend sends array of objects already mapped)
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        
        // Map Thai keys to field names
        const rowData = {};
        Object.keys(row).forEach(key => {
          const fieldName = headerMap[key] || key;
          rowData[fieldName] = row[key];
        });
        
        try {
          const assetCode = rowData.assetCode;
          const assetName = rowData.assetName;
          
          if (!assetCode || !assetName) {
            continue;
          }
          
          // Check if asset already exists (SKIP duplicate)
          const existing = await prisma.asset.findUnique({ where: { assetCode: String(assetCode) } });
          if (existing) {
            results.skipped++;
            continue;
          }
          
          // Find or create category
          let categoryId = null;
          if (rowData.category) {
            let cat = await prisma.category.findFirst({ where: { name: String(rowData.category) } });
            if (!cat) cat = await prisma.category.create({ data: { name: String(rowData.category) } });
            categoryId = cat.id;
          }
          
          // Find or create department
          let departmentId = null;
          if (rowData.department) {
            let dept = await prisma.department.findFirst({ where: { name: String(rowData.department) } });
            if (!dept) dept = await prisma.department.create({ data: { name: String(rowData.department) } });
            departmentId = dept.id;
          }
          
          // Find or create location
          let locationId = null;
          if (rowData.location) {
            let loc = await prisma.location.findFirst({ where: { name: String(rowData.location) } });
            if (!loc) loc = await prisma.location.create({ data: { name: String(rowData.location) } });
            locationId = loc.id;
          }
          
          // Map status
          const statusMap = {
            'พร้อมใช้': 'AVAILABLE', 'ดี': 'AVAILABLE', 'AVAILABLE': 'AVAILABLE',
            'ถูกยืม': 'ON_LOAN', 'ON_LOAN': 'ON_LOAN',
            'กำลังซ่อม': 'UNDER_REPAIR', 'UNDER_REPAIR': 'UNDER_REPAIR',
            'ตัดออก': 'RETIRED', 'RETIRED': 'RETIRED',
            'แทงจำหน่าย': 'TRANSFERRED', 'TRANSFERRED': 'TRANSFERRED',
            'ขาย': 'SOLD', 'SOLD': 'SOLD',
            'สูญหาย': 'LOST', 'LOST': 'LOST',
            'เสีย': 'DAMAGED', 'DAMAGED': 'DAMAGED',
            'ตรวจสอบไม่ได้': 'UNDER_REVIEW', 'UNDER_REVIEW': 'UNDER_REVIEW',
            'หาไม่เจอ': 'NOT_FOUND', 'NOT_FOUND': 'NOT_FOUND',
            'รอจำหน่าย': 'PENDING_DISPOSAL', 'PENDING_DISPOSAL': 'PENDING_DISPOSAL'
          };
          const statusVal = rowData.status ? String(rowData.status).toUpperCase().trim() : 'AVAILABLE';
          const mappedStatus = statusMap[statusVal] || statusMap[statusVal.trim()] || 'AVAILABLE';
          
          // Parse purchase date (handle Excel serial number or string)
          let purchaseDate = null;
          if (rowData.purchaseDate) {
            const val = rowData.purchaseDate;
            if (typeof val === 'number') {
              // Excel serial date
              purchaseDate = new Date(Math.floor((val - 25569) * 86400 * 1000));
            } else if (typeof val === 'string') {
              const parsed = new Date(val);
              if (!isNaN(parsed)) purchaseDate = parsed;
            }
          }
          
          // Parse purchase price
          let purchasePrice = null;
          if (rowData.purchasePrice) {
            const val = String(rowData.purchasePrice).replace(/,/g, '');
            const num = parseFloat(val);
            if (!isNaN(num)) purchasePrice = num;
          }
          
          // Find assignedTo (employee) by name
          let assignedToId = null;
          if (rowData.assignedTo) {
            const emp = await prisma.employee.findFirst({ where: { name: String(rowData.assignedTo) } });
            if (emp) assignedToId = emp.id;
          }
          
          await prisma.asset.create({
            data: {
              assetCode: String(assetCode),
              assetName: String(assetName),
              serialNumber: rowData.serialNumber ? String(rowData.serialNumber) : null,
              categoryId,
              brand: rowData.brand ? String(rowData.brand) : null,
              purchaseDate,
              purchasePrice,
              status: mappedStatus,
              locationId,
              departmentId,
              assignedToId,
              poNo: rowData.poNo ? String(rowData.poNo) : null,
              mangoStatus: rowData.mangoStatus ? String(rowData.mangoStatus) : null,
              company: rowData.company || 'STRR',
              projectNo: rowData.projectNo ? String(rowData.projectNo) : null
            }
          });
          results.created++;
        } catch (e) {
          results.errors.push(`Row ${i + 1}: ${e.message}`);
        }
      }
      
      // Clean up temp file
      try {
        fs.unlinkSync(file.filepath);
      } catch (e) { /* ignore */ }
      
      sendJSON(res, 200, results);
      return;
    }

    // ============ FILE UPLOAD ============
    if (pathname === '/api/uploads' && method === 'POST') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const contentType = req.headers['content-type'] || '';
      if (!contentType.includes('multipart/form-data')) {
        sendJSON(res, 400, { error: 'Content-Type must be multipart/form-data' }); return;
      }
      
      // Parse multipart manually (simple version)
      const chunks = [];
      for await (const chunk of req) { chunks.push(chunk); }
      const body = Buffer.concat(chunks);
      
      // Get boundary from content-type
      const boundaryMatch = contentType.match(/boundary=(.+)/);
      if (!boundaryMatch) { sendJSON(res, 400, { error: 'No boundary found' }); return; }
      const boundary = boundaryMatch[1];
      
      // Parse parts
      const parts = body.toString('binary').split('--' + boundary);
      const files = [];
      
      for (const part of parts) {
        if (part.includes('filename="')) {
          const filenameMatch = part.match(/filename="([^"]+)"/);
          const nameMatch = part.match(/name="([^"]+)"/);
          if (filenameMatch && nameMatch) {
            const filename = filenameMatch[1];
            const fieldname = nameMatch[1];
            const contentMatch = part.match(/\r\n\r\n([\s\S]+)--/);
            if (contentMatch) {
              const fileContent = contentMatch[1];
              // Generate unique filename
              const ext = path.extname(filename);
              const uniqueName = Date.now() + '-' + Math.random().toString(36).substr(2, 9) + ext;
              const filepath = path.join(uploadsDir, uniqueName);
              
              // Write file (convert from binary string to buffer)
              const buffer = Buffer.from(fileContent, 'binary');
              fs.writeFileSync(filepath, buffer);
              
              files.push({
                fieldname,
                originalname: filename,
                filename: uniqueName,
                url: '/api/uploads/' + uniqueName
              });
            }
          }
        }
      }
      
      sendJSON(res, 200, { files });
      return;
    }

    // Serve uploaded files
    if (pathname.startsWith('/api/uploads/') && method === 'GET') {
      const filename = pathname.replace('/api/uploads/', '');
      const filepath = path.join(uploadsDir, filename);
      if (fs.existsSync(filepath)) {
        const ext = path.extname(filename).toLowerCase();
        const contentTypes = {
          '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.pdf': 'application/pdf'
        };
        res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
        res.setHeader('Content-Disposition', 'inline; filename="' + filename + '"');
        fs.createReadStream(filepath).pipe(res);
      } else {
        sendJSON(res, 404, { error: 'File not found' });
      }
      return;
    }

    if (pathname === '/api/assets' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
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
          notes: body.notes,
            glDate: body.glDate ? new Date(body.glDate) : null,
            voucherNo: body.voucherNo,
            poNo: body.poNo,
            prNo: body.prNo,
            vendor: body.vendor,
            refCode: body.refCode,
            taxNo: body.taxNo,
            description: body.description,
            mangoStatus: body.mangoStatus
        }
      });
      sendJSON(res, 201, data);
      return;
    }
    
    const assetMatch = pathname.match(/^\/api\/assets\/(\d+)$/);
    if (assetMatch) {
      const id = parseInt(assetMatch[1]);
      if (method === 'GET') {
        const data = await prisma.asset.findUnique({
          where: { id },
          include: { category: true, location: true, department: true, assignedTo: true }
        });
        if (data) sendJSON(res, 200, data);
        else sendJSON(res, 404, { error: 'Not found' });
        return;
      }
      if (method === 'PUT') {
        const user = authenticate(req);
        if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
          sendJSON(res, 403, { error: 'Forbidden' }); return;
        }
        const body = await parseBody(req);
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
        sendJSON(res, 200, data);
        return;
      }
      if (method === 'DELETE') {
        const user = authenticate(req);
        if (!user || !['ADMIN'].includes(user.role)) {
          sendJSON(res, 403, { error: 'Forbidden' }); return;
        }
        await prisma.asset.delete({ where: { id } });
        sendJSON(res, 200, { message: 'Deleted' });
        return;
      }
    }
    
    // ============ LOANS ============
    if (pathname === '/api/loans' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      let where = {};
      if (user.role === 'IT_TECHNICIAN' || user.role === 'USER') {
        where = { borrowerId: user.employeeId };
      }
      
      const data = await prisma.loan.findMany({
        where,
        include: { asset: true, borrower: true, owner: true, fromLocation: true, toLocation: true },
        orderBy: { createdAt: 'desc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    if (pathname === '/api/loans' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const body = await parseBody(req);
      
      await prisma.asset.update({
        where: { id: parseInt(body.assetId) },
        data: { status: 'ON_LOAN' }
      });
      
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
      sendJSON(res, 201, data);
      return;
    }
    
    const loanReturnMatch = pathname.match(/^\/api\/loans\/(\d+)\/return$/);
    if (loanReturnMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(loanReturnMatch[1]);
      const loan = await prisma.loan.findUnique({ where: { id } });
      
      await prisma.asset.update({
        where: { id: loan.assetId },
        data: { status: 'AVAILABLE' }
      });
      
      const data = await prisma.loan.update({
        where: { id },
        data: { status: 'RETURNED', actualReturnDate: new Date() }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // ============ REPAIRS ============
    // ============ SERVICE REQUESTS ============
    if (pathname === '/api/service-requests' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      let where = {};
      // IT_TECHNICIAN sees assigned requests, ADMIN/ASSET_MANAGER sees all, USER sees own (only if has employeeId)
      if (user.role === 'IT_TECHNICIAN' && user.employeeId) {
        where = { assignedToId: user.employeeId };
      } else if (user.role === 'USER' && user.employeeId) {
        where = { requesterId: user.employeeId };
      }
      // ADMIN/ASSET_MANAGER sees all - no where filter needed
      
      // Optional filters from query
      const { status, serviceType, priority } = parsedUrl.query;
      if (status) where.status = status;
      if (serviceType) where.serviceType = serviceType;
      if (priority) where.priority = priority;
      
      const data = await prisma.serviceRequest.findMany({
        where,
        include: { 
          asset: true, 
          requester: { include: { department: true } }, 
          assignedTo: true,
          approvedBy: true
        },
        orderBy: { createdAt: 'desc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // Service Categories
    if (pathname === '/api/service-categories' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      const data = await prisma.serviceCategory.findMany({ orderBy: { name: 'asc' } });
      sendJSON(res, 200, data);
      return;
    }
    
    if (pathname === '/api/service-categories' && method === 'POST') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const body = await parseBody(req);
      const data = await prisma.serviceCategory.create({
        data: {
          name: body.name,
          icon: body.icon || '📋',
          description: body.description || null
        }
      });
      sendJSON(res, 201, data);
      return;
    }
    
    const catMatch = pathname.match(/^\/api\/service-categories\/(\d+)$/);
    if (catMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(catMatch[1]);
      const body = await parseBody(req);
      const data = await prisma.serviceCategory.update({
        where: { id },
        data: {
          name: body.name,
          icon: body.icon,
          description: body.description || null
        }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    if (catMatch && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      await prisma.serviceCategory.delete({ where: { id: parseInt(catMatch[1]) } });
      sendJSON(res, 200, { success: true });
      return;
    }
    
    if (pathname === '/api/service-requests' && method === 'POST') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      // Check if user has employeeId
      if (!user.employeeId) {
        sendJSON(res, 400, { error: 'User not linked to employee. Please contact admin.' }); 
        return; 
      }
      
      const body = await parseBody(req);
      
      // Auto set needApproval if cost > 0
      const cost = parseFloat(body.cost || 0);
      const needApproval = cost > 0;
      
      const data = await prisma.serviceRequest.create({
        data: {
          requesterId: user.employeeId,
          assetId: body.assetId ? parseInt(body.assetId) : null,
          categoryId: body.categoryId ? parseInt(body.categoryId) : null,
          serviceType: body.serviceType || 'OTHER',
          subject: body.subject,
          description: body.description,
          priority: body.priority || 'NORMAL',
          status: needApproval ? 'WAITING_APPROVAL' : 'PENDING',
          needApproval: needApproval,
          notes: body.notes || null,
          imageUrls: body.imageUrls || null
        }
      });
      sendJSON(res, 201, data);
      return;
    }
    
    const serviceMatch = pathname.match(/^\/api\/service-requests\/(\d+)$/);
    if (serviceMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const id = parseInt(serviceMatch[1]);
      const body = await parseBody(req);
      const updateData = {};
      
      // Handle status changes
      if (body.status) {
        updateData.status = body.status;
        
        if (body.status === 'APPROVED' && ['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
          // Approve request
          updateData.approvedById = user.employeeId;
          updateData.approvedAt = new Date();
          updateData.approvalNotes = body.approvalNotes;
          updateData.status = 'APPROVED'; // Move to approved, then IT can start work
        } else if (body.status === 'REJECTED' && ['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
          updateData.approvedById = user.employeeId;
          updateData.approvedAt = new Date();
          updateData.approvalNotes = body.approvalNotes;
        } else if (body.status === 'IN_PROGRESS') {
          // IT starts working
          updateData.assignedToId = user.employeeId;
        } else if (body.status === 'COMPLETED') {
          updateData.completedAt = new Date();
        }
      }
      
      if (body.assignedToId) updateData.assignedToId = parseInt(body.assignedToId);
      if (body.priority) updateData.priority = body.priority;
      if (body.cost !== undefined) updateData.cost = body.cost ? parseFloat(body.cost) : null;
      if (body.notes !== undefined) updateData.notes = body.notes;
      if (body.externalVendor !== undefined) updateData.externalVendor = body.externalVendor;
      
      const data = await prisma.serviceRequest.update({ where: { id }, data: updateData });
      
      // Send email notification on status change
      if (body.status) {
        const serviceRequest = await prisma.serviceRequest.findUnique({
          where: { id },
          include: { requester: true, assignedTo: true }
        });
        
        // Get requester's email
        const requesterEmail = serviceRequest.requester?.email;
        
        // Status labels
        const statusLabels = {
          'PENDING': 'รอดำเนินการ',
          'WAITING_APPROVAL': 'รออนุมัติ',
          'APPROVED': 'อนุมัติแล้ว',
          'IN_PROGRESS': 'กำลังดำเนินการ',
          'COMPLETED': 'เสร็จแล้ว',
          'CANCELLED': 'ยกเลิก',
          'REJECTED': 'ไม่อนุมัติ'
        };
        
        if (requesterEmail) {
          let emailSubject = '';
          let emailBody = '';
          
          if (body.status === 'IN_PROGRESS') {
            emailSubject = '[STRR] งานของคุณกำลังดำเนินการ - ' + serviceRequest.subject;
            emailBody = '<h3>เรื่อง: ' + serviceRequest.subject + '</h3>' +
              '<p>สถานะ: <strong style="color: blue;">' + statusLabels[body.status] + '</strong></p>' +
              '<p>ผู้รับผิดชอบ: ' + (serviceRequest.assignedTo?.name || '-') + '</p>' +
              '<p>รายละเอียด: ' + serviceRequest.description + '</p>' +
              '<p>-- ระบบจัดการสินทรัพย์ STRR</p>';
          } else if (body.status === 'COMPLETED') {
            emailSubject = '[STRR] งานของคุณเสร็จเรียบร้อยแล้ว - ' + serviceRequest.subject;
            emailBody = '<h3>เรื่อง: ' + serviceRequest.subject + '</h3>' +
              '<p>สถานะ: <strong style="color: green;">' + statusLabels[body.status] + '</strong></p>' +
              '<p>ดำเนินการเสร็จเมื่อ: ' + new Date().toLocaleString('th-TH') + '</p>' +
              '<p>หมายเหตุ: ' + (serviceRequest.notes || '-') + '</p>' +
              '<p>-- ระบบจัดการสินทรัพย์ STRR</p>';
          } else if (body.status === 'REJECTED') {
            emailSubject = '[STRR] งานของคุณไม่ได้รับอนุมัติ - ' + serviceRequest.subject;
            emailBody = '<h3>เรื่อง: ' + serviceRequest.subject + '</h3>' +
              '<p>สถานะ: <strong style="color: red;">' + statusLabels[body.status] + '</strong></p>' +
              '<p>หมายเหตุ: ' + (body.approvalNotes || '-') + '</p>' +
              '<p>-- ระบบจัดการสินทรัพย์ STRR</p>';
          }
          
          if (emailSubject && emailBody) {
            sendEmail(requesterEmail, emailSubject, emailBody);
          }
        }
        
        // Also notify assigned IT staff on new assignment
        if (body.status === 'IN_PROGRESS' && serviceRequest.assignedTo?.email) {
          const emailSubject = '[STRR] มีงานใหม่ต้องดำเนินการ - ' + serviceRequest.subject;
          const emailBody = '<h3>เรื่อง: ' + serviceRequest.subject + '</h3>' +
            '<p>ผู้ขอ: ' + (serviceRequest.requester?.name || '-') + '</p>' +
            '<p>สถานะ: <strong style="color: blue;">กำลังดำเนินการ</strong></p>' +
            '<p>Priority: ' + serviceRequest.priority + '</p>' +
            '<p>รายละเอียด: ' + serviceRequest.description + '</p>' +
            '<p>-- ระบบจัดการสินทรัพย์ STRR</p>';
          sendEmail(serviceRequest.assignedTo.email, emailSubject, emailBody);
        }
      }
      
      sendJSON(res, 200, data);
      return;
    }
    
    if (serviceMatch && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || !['ADMIN', 'ASSET_MANAGER'].includes(user.role)) {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      await prisma.serviceRequest.delete({ where: { id: parseInt(serviceMatch[1]) } });
      sendJSON(res, 200, { success: true });
      return;
    }
    
    // ============ REPORTS ============
    if (pathname === '/api/reports/assets' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const { startDate, endDate, category, department } = parsedUrl.query;
      const where = {};
      if (startDate) where.purchaseDate = { gte: new Date(startDate) };
      if (endDate) where.purchaseDate = { ...where.purchaseDate, lte: new Date(endDate) };
      if (category) where.categoryId = parseInt(category);
      if (department) where.departmentId = parseInt(department);
      
      const data = await prisma.asset.findMany({
        where,
        include: { category: true, department: true, location: true },
        orderBy: { purchaseDate: 'desc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    if (pathname === '/api/reports/loans' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const { startDate, endDate, status } = parsedUrl.query;
      const where = {};
      if (startDate) where.loanDate = { gte: new Date(startDate) };
      if (endDate) where.loanDate = { ...where.loanDate, lte: new Date(endDate) };
      if (status) where.status = status;
      
      const data = await prisma.loan.findMany({
        where,
        include: { asset: true, borrower: true, fromLocation: true, toLocation: true },
        orderBy: { loanDate: 'desc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    if (pathname === '/api/reports/service-requests' && method === 'GET') {
      const user = authenticate(req);
      if (!user) { sendJSON(res, 401, { error: 'Unauthorized' }); return; }
      
      const { startDate, endDate, status, serviceType } = parsedUrl.query;
      const where = {};
      if (startDate) where.createdAt = { gte: new Date(startDate) };
      if (endDate) where.createdAt = { ...where.createdAt, lte: new Date(endDate) };
      if (status) where.status = status;
      if (serviceType) where.serviceType = serviceType;
      
      const data = await prisma.serviceRequest.findMany({
        where,
        include: { asset: true, requester: true, assignedTo: true, approvedBy: true },
        orderBy: { createdAt: 'desc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // ============ USERS (Admin only) ============
    if (pathname === '/api/users' && method === 'GET') {
      const user = authenticate(req);
      if (!user || user.role !== 'ADMIN') {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const data = await prisma.user.findMany({
        include: { employee: { include: { department: true } } },
        orderBy: { username: 'asc' }
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // Admin: Create user (with auto employee creation)
    if (pathname === '/api/users' && method === 'POST') {
      const user = authenticate(req);
      if (!user || user.role !== 'ADMIN') {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const body = await parseBody(req);
      
      // Validate required fields
      if (!body.username || !body.name || !body.department || !body.password) {
        sendJSON(res, 400, { error: 'Missing required fields: username, name, department, password' }); 
        return;
      }
      
      // Check if department exists, if not create it
      let dept = await prisma.department.findFirst({ where: { name: body.department } });
      if (!dept) {
        dept = await prisma.department.create({ data: { name: body.department } });
      }
      
      // Generate employee code
      const maxEmp = await prisma.employee.aggregate({ _max: { employeeCode: true } });
      const nextNum = parseInt(maxEmp._max.employeeCode?.replace('EMP', '') || 0) + 1;
      const employeeCode = 'EMP' + String(nextNum).padStart(3, '0');
      
      // Create employee first
      const employee = await prisma.employee.create({
        data: {
          employeeCode: employeeCode,
          name: body.name,
          email: body.email || body.username + '@strr.com',
          departmentId: dept.id
        }
      });
      
      // Create user linked to employee
      const password = await bcrypt.hash(body.password, 10);
      const newUser = await prisma.user.create({
        data: {
          username: body.username,
          password,
          role: body.role || 'USER',
          employeeId: employee.id
        }
      });
      
      sendJSON(res, 201, { ...newUser, password: undefined, employee: employee });
      return;
    }
    
    // Admin: Update user
    const userMatch = pathname.match(/^\/api\/users\/(\d+)$/);
    if (userMatch && method === 'PUT') {
      const user = authenticate(req);
      if (!user || user.role !== 'ADMIN') {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(userMatch[1]);
      const body = await parseBody(req);
      const updateData = {};
      if (body.role) updateData.role = body.role;
      if (body.password) updateData.password = await bcrypt.hash(body.password, 10);
      
      const data = await prisma.user.update({ where: { id }, data: updateData });
      sendJSON(res, 200, { ...data, password: undefined });
      return;
    }
    
    // Admin: Delete user
    if (userMatch && method === 'DELETE') {
      const user = authenticate(req);
      if (!user || user.role !== 'ADMIN') {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const id = parseInt(userMatch[1]);
      if (id === user.id) {
        sendJSON(res, 400, { error: 'Cannot delete yourself' }); return;
      }
      await prisma.user.delete({ where: { id } });
      sendJSON(res, 200, { message: 'Deleted' });
      return;
    }
    
    // ============ AUDIT LOGS ============
    if (pathname === '/api/audit-logs' && method === 'GET') {
      const user = authenticate(req);
      if (!user || user.role !== 'ADMIN') {
        sendJSON(res, 403, { error: 'Forbidden' }); return;
      }
      const data = await prisma.auditLog.findMany({
        orderBy: { timestamp: 'desc' },
        take: 100
      });
      sendJSON(res, 200, data);
      return;
    }
    
    // 404
    sendJSON(res, 404, { error: 'Not Found', url: pathname });
    
  } catch (error) {
    console.error(error);
    sendJSON(res, 500, { error: error.message });
  }
}

const server = http.createServer(handleRequest);
server.listen(3000, '0.0.0.0', () => {
  console.log('STRR API Server running on port 3000');
});
