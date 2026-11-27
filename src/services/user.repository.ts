import { supabase } from '@/lib/supabase';
import { isUserRole, type UserModel, type UserRole } from '@/types';
import { toDate } from '@/lib/date';

type UserRow = {
  id: string;
  email: string;
  role: string;
  displayName: string;
  createdAt: string;
};

function mapUser(row: UserRow | null): UserModel | null {
  if (!row || !isUserRole(row.role)) return null;
  return {
    uid: row.id,
    email: row.email,
    role: row.role,
    displayName: row.displayName ?? '',
    createdAt: toDate(row.createdAt),
  };
}

export class UserRepository {
  async getById(uid: string): Promise<UserModel | null> {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('id', uid)
      .maybeSingle();
    if (error) throw error;
    return mapUser(data as UserRow | null);
  }

  async create(uid: string, data: Omit<UserModel, 'uid' | 'createdAt'>): Promise<void> {
    const { error } = await supabase.from('users').upsert(
      {
        id: uid,
        email: data.email,
        role: data.role,
        displayName: data.displayName,
      },
      { onConflict: 'id' },
    );
    if (error) throw error;
  }

  async updateRole(uid: string, role: UserRole): Promise<void> {
    const { error } = await supabase.from('users').update({ role }).eq('id', uid);
    if (error) throw error;
  }

  async updateDisplayName(uid: string, displayName: string): Promise<void> {
    const { error } = await supabase
      .from('users')
      .update({ displayName })
      .eq('id', uid);
    if (error) throw error;
  }

  listenById(
    uid: string,
    callback: (user: UserModel | null) => void,
    onError?: (error: Error) => void,
  ): () => void {
    let active = true;
    const load = async () => {
      try {
        const user = await this.getById(uid);
        if (active) callback(user);
      } catch (error) {
        if (active) onError?.(error as Error);
      }
    };

    const channel = supabase
      .channel(`medicq-user-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'users', filter: `id=eq.${uid}` },
        () => void load(),
      )
      .subscribe((status, error) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          onError?.(error instanceof Error ? error : new Error('Realtime profil Supabase terputus.'));
        }
      });

    void load();
    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }
}

export const userRepository = new UserRepository();
