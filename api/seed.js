const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:P@ssw0rd1234@localhost:5432/myapp?schema=public"
    }
  }
});

async function seed() {
  console.log('Seeding database...');
  
  // Categories
  const categories = await prisma.category.createMany({
    data: [
      { name: 'คอมพิวเตอร์', description: 'เครื่องคอมพิวเตอร์และอุปกรณ์ต่อพ่วง' },
      { name: 'เครื่องปริ้นท์', description: 'เครื่องพิมพ์และอุปกรณ์พิมพ์' },
      { name: 'โทรศัพท์', description: 'โทรศัพท์และอุปกรณ์สื่อสาร' },
      { name: 'เครื่องมือวัด', description: 'อุปกรณ์และเครื่องมือวัด' },
      { name: 'เฟอร์นิเจอร์', description: 'โต๊ะ, เก้าอี้, ตู้เก็บเอกสาร' },
      { name: 'ยานพาหนะ', description: 'รถยนต์, มอเตอร์ไซค์' },
    ]
  });
  console.log('Categories created:', categories.count);
  
  // Departments
  const departments = await prisma.department.createMany({
    data: [
      { name: 'บัญชี', description: 'แผนกบัญชีและการเงิน' },
      { name: 'การตลาด', description: 'แผนกการตลาดและขาย' },
      { name: 'IT', description: 'แผนกเทคโนโลยีสารสนเทศ' },
      { name: 'บริหาร', description: 'ฝ่ายบริหารและบุคคล' },
      { name: 'Construction', description: 'แผนกงานก่อสร้าง' },
    ]
  });
  console.log('Departments created:', departments.count);
  
  // Locations
  const locations = await prisma.location.createMany({
    data: [
      { name: 'สำนักงานใหญ่', address: '123 ถนนสุขุมวิท กรุงเทพฯ' },
      { name: 'ไซต์งาน A', address: 'นิคมอุตสาหกรรมแหลมฉบัง' },
      { name: 'ไซต์งาน B', address: 'นิคมอุตสาหกรรมบางปลา' },
      { name: 'สาขาภาคเหนือ', address: 'จังหวัดเชียงใหม่' },
    ]
  });
  console.log('Locations created:', locations.count);
  
  // Employees
  const employees = await prisma.employee.createMany({
    data: [
      { employeeCode: 'EMP001', name: 'สมชาย ใจดี', email: 'somchai@strr.com', position: 'ผู้จัดการ IT', departmentId: 3, contact: '081-234-5678' },
      { employeeCode: 'EMP002', name: 'สมหญิง รักงาน', email: 'somying@strr.com', position: 'พนักงานบัญชี', departmentId: 1, contact: '082-345-6789' },
      { employeeCode: 'EMP003', name: 'วิชัย มั่นคง', email: 'vichai@strr.com', position: 'ช่างซ่อมคอมพิวเตอร์', departmentId: 3, contact: '083-456-7890' },
      { employeeCode: 'EMP004', name: 'นภา สว่างจิต', email: 'napa@strr.com', position: 'ผู้จัดการฝ่ายบริหาร', departmentId: 4, contact: '084-567-8901' },
      { employeeCode: 'EMP005', name: 'ธนา เจริญรุ่ง', email: 'thana@strr.com', position: 'วิศวกรโยธา', departmentId: 5, contact: '085-678-9012' },
    ]
  });
  console.log('Employees created:', employees.count);
  
  console.log('Seeding completed!');
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
