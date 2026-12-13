// In-memory stub for local appointments (replaces dexie which is not installed)
export interface LocalAppointment {
  id: string;
  patientName: string;
  fileNumber: string;
  patientAge?: string;
  examType: string; // MRI, CT, etc.
  examList: string[];
  doctorName?: string;
  refNo?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  status: 'pending' | 'processing' | 'done' | 'scheduled';
  notes?: string;

  // Operational fields
  registrationNumber?: string;
  performedBy?: string;
  performedByName?: string;
  startedAt?: Date;
  completedAt?: Date;

  // Booking fields
  scheduledDate?: string;
  roomNumber?: string;
  preparation?: string;

  // Sync
  isSynced?: boolean;
  createdAt: Date;
}

class InMemoryAppointmentTable {
  private store = new Map<string, LocalAppointment>();

  async toArray(): Promise<LocalAppointment[]> {
    return Array.from(this.store.values());
  }

  async get(id: string): Promise<LocalAppointment | undefined> {
    return this.store.get(id);
  }

  async put(item: LocalAppointment): Promise<string> {
    this.store.set(item.id, item);
    return item.id;
  }

  async add(item: LocalAppointment): Promise<string> {
    this.store.set(item.id, item);
    return item.id;
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }

  async clear(): Promise<void> {
    this.store.clear();
  }
}

class RadiologyDatabase {
  appointments = new InMemoryAppointmentTable();
}

export const dbLocal = new RadiologyDatabase();
