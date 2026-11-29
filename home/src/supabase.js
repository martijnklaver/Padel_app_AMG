import { createClient } from '@supabase/supabase-js'
import { AUTH_OPTIONS } from '../../shared/authStorage'

// Leest of de pagina geopend is via een link uit de mail, vóórdat Supabase de
// gegevens uit het adres haalt: 'invite' (uitnodiging) of 'recovery' (wachtwoord vergeten)
export const linkType = new URLSearchParams(window.location.hash.slice(1)).get('type')

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, AUTH_OPTIONS)
