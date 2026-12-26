import { ClassItem, Student } from '../types';

/**
 * Contoh kelas & murid fiktif netral (tanpa data pribadi nyata) agar pengguna baru
 * dapat langsung mencoba seluruh fitur sebelum mengisi data sekolah masing-masing.
 */
export const SAMPLE_SCHOOL_SD_ID = 'sch_sd';
export const SAMPLE_SCHOOL_MTS_ID = 'sch_mts';

export const SAMPLE_CLASSES: ClassItem[] = [
  {
    id: '5A',
    schoolId: SAMPLE_SCHOOL_SD_ID,
    name: 'Kelas 5A',
    roleType: 'kelas',
    level: 'SD',
    homeroomTeacher: 'Nama Guru, S.Pd.'
  },
  {
    id: 'VII-A',
    schoolId: SAMPLE_SCHOOL_MTS_ID,
    name: 'Kelas VII-A',
    roleType: 'mapel',
    level: 'MTs'
  }
];

export const SAMPLE_STUDENTS: Student[] = [
  { id: 'stu_5a_01', classId: '5A', nisn: '0000000001', name: 'Aditya Pratama', gender: 'L', parent: 'Bapak Hendra', wa: '', status: 'Aktif' },
  { id: 'stu_5a_02', classId: '5A', nisn: '0000000002', name: 'Aulia Rahmadani', gender: 'P', parent: 'Ibu Sari', wa: '', status: 'Aktif' },
  { id: 'stu_5a_03', classId: '5A', nisn: '0000000003', name: 'Bima Saputra', gender: 'L', parent: 'Bapak Rudi', wa: '', status: 'Aktif' },
  { id: 'stu_5a_04', classId: '5A', nisn: '0000000004', name: 'Citra Lestari', gender: 'P', parent: 'Ibu Dewi', wa: '', status: 'Aktif' },
  { id: 'stu_5a_05', classId: '5A', nisn: '0000000005', name: 'Dimas Kurniawan', gender: 'L', parent: 'Bapak Arif', wa: '', status: 'Aktif' },
  { id: 'stu_5a_06', classId: '5A', nisn: '0000000006', name: 'Firda Nabila', gender: 'P', parent: 'Ibu Ratna', wa: '', status: 'Aktif' },
  { id: 'stu_5a_07', classId: '5A', nisn: '0000000007', name: 'Gilang Ramadhan', gender: 'L', parent: 'Bapak Yusuf', wa: '', status: 'Aktif' },
  { id: 'stu_5a_08', classId: '5A', nisn: '0000000008', name: 'Hana Safitri', gender: 'P', parent: 'Ibu Lina', wa: '', status: 'Aktif' },
  { id: 'stu_7a_01', classId: 'VII-A', nisn: '0000000101', name: 'Irfan Maulana', gender: 'L', parent: 'Bapak Rahman', wa: '', status: 'Aktif' },
  { id: 'stu_7a_02', classId: 'VII-A', nisn: '0000000102', name: 'Kaila Putri', gender: 'P', parent: 'Ibu Maya', wa: '', status: 'Aktif' },
  { id: 'stu_7a_03', classId: 'VII-A', nisn: '0000000103', name: 'Naufal Hakim', gender: 'L', parent: 'Bapak Salim', wa: '', status: 'Aktif' },
  { id: 'stu_7a_04', classId: 'VII-A', nisn: '0000000104', name: 'Zahra Amelia', gender: 'P', parent: 'Ibu Nina', wa: '', status: 'Aktif' }
];
