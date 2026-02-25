/*
  # Add Helpdesk Agents Table

  1. New Tables
    - `agents`
      - `id` (uuid, primary key, references auth.users)
      - `full_name` (text) - Full name of the agent
      - `email` (text, unique) - Email of the agent
      - `created_at` (timestamptz)

  2. Security
    - Enable RLS on agents table
    - Allow agents to read their own data
    - Allow public signup (for initial demo)
*/

CREATE TABLE IF NOT EXISTS agents (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text UNIQUE NOT NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE agents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agents can read own data"
  ON agents FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Anyone can insert agent"
  ON agents FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Agents can update own profile"
  ON agents FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);