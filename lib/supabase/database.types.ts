
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "academies": {
                  Row: {
                    "brand_accent": string,"brand_primary": string,"country": string,"cover_path": string | null,"created_at": string,"created_by": string | null,"currency": string,"id": string,"legal_name": string | null,"locale": string,"logo_path": string | null,"name": string,"onboarding_completed_at": string | null,"settings": NonNullable<Json>,"slug": string,"status": Database["public"]['Enums']["academy_status"],"timezone": string,"updated_at": string,"welcome_message": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "brand_accent"?: string,"brand_primary"?: string,"country"?: string,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name": string,"onboarding_completed_at"?: string | null,"settings"?: NonNullable<Json>,"slug": string,"status"?: Database["public"]['Enums']["academy_status"],"timezone"?: string,"updated_at"?: string,"welcome_message"?: string | null
                  }
                  Update: {
                    "brand_accent"?: string,"brand_primary"?: string,"country"?: string,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"currency"?: string,"id"?: string,"legal_name"?: string | null,"locale"?: string,"logo_path"?: string | null,"name"?: string,"onboarding_completed_at"?: string | null,"settings"?: NonNullable<Json>,"slug"?: string,"status"?: Database["public"]['Enums']["academy_status"],"timezone"?: string,"updated_at"?: string,"welcome_message"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"academy_secrets": {
                  Row: {
                    "academy_id": string,"checkin_key": string,"rotated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"checkin_key"?: string,"rotated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"checkin_key"?: string,"rotated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academy_secrets_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: true
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"academy_subscriptions": {
                  Row: {
                    "academy_id": string,"billing_interval": string | null,"cancel_at_period_end": boolean,"current_period_end": string | null,"plan_id": string,"provider": string | null,"provider_customer_id": string | null,"provider_subscription_id": string | null,"status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"billing_interval"?: string | null,"cancel_at_period_end"?: boolean,"current_period_end"?: string | null,"plan_id": string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"billing_interval"?: string | null,"cancel_at_period_end"?: boolean,"current_period_end"?: string | null,"plan_id"?: string,"provider"?: string | null,"provider_customer_id"?: string | null,"provider_subscription_id"?: string | null,"status"?: Database["public"]['Enums']["subscription_status"],"trial_ends_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "academy_subscriptions_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: true
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "academy_subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "saas_plans"
      referencedColumns: ["id"]
    }
                  ]
                },"arena_displays": {
                  Row: {
                    "academy_id": string,"command": Json | null,"command_at": string | null,"command_seq": number,"created_at": string,"created_by": string | null,"effects_enabled": boolean,"id": string,"last_seen_at": string | null,"name": string,"playlist_id": string | null,"revoked_at": string | null,"token_hash": string,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"command"?: Json | null,"command_at"?: string | null,"command_seq"?: number,"created_at"?: string,"created_by"?: string | null,"effects_enabled"?: boolean,"id"?: string,"last_seen_at"?: string | null,"name": string,"playlist_id"?: string | null,"revoked_at"?: string | null,"token_hash": string,"unit_id"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"command"?: Json | null,"command_at"?: string | null,"command_seq"?: number,"created_at"?: string,"created_by"?: string | null,"effects_enabled"?: boolean,"id"?: string,"last_seen_at"?: string | null,"name"?: string,"playlist_id"?: string | null,"revoked_at"?: string | null,"token_hash"?: string,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "arena_displays_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "arena_displays_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "arena_playlists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "arena_displays_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"arena_pairings": {
                  Row: {
                    "claimed_at": string | null,"code": string,"created_at": string,"display_id": string | null,"expires_at": string,"secret_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claimed_at"?: string | null,"code": string,"created_at"?: string,"display_id"?: string | null,"expires_at"?: string,"secret_hash": string
                  }
                  Update: {
                    "claimed_at"?: string | null,"code"?: string,"created_at"?: string,"display_id"?: string | null,"expires_at"?: string,"secret_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "arena_pairings_display_id_fkey"
      columns: ["display_id"]
isOneToOne: false
      referencedRelation: "arena_displays"
      referencedColumns: ["id"]
    }
                  ]
                },"arena_playlist_items": {
                  Row: {
                    "academy_id": string,"config": NonNullable<Json>,"created_at": string,"duration_seconds": number,"enabled": boolean,"id": string,"kind": string,"playlist_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"config"?: NonNullable<Json>,"created_at"?: string,"duration_seconds"?: number,"enabled"?: boolean,"id"?: string,"kind": string,"playlist_id": string,"position"?: number
                  }
                  Update: {
                    "academy_id"?: string,"config"?: NonNullable<Json>,"created_at"?: string,"duration_seconds"?: number,"enabled"?: boolean,"id"?: string,"kind"?: string,"playlist_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "arena_playlist_items_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "arena_playlist_items_playlist_id_fkey"
      columns: ["playlist_id"]
isOneToOne: false
      referencedRelation: "arena_playlists"
      referencedColumns: ["id"]
    }
                  ]
                },"arena_playlists": {
                  Row: {
                    "academy_id": string,"created_at": string,"id": string,"is_default": boolean,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"name": string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "arena_playlists_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_changes": {
                  Row: {
                    "academy_id": string,"attendance_id": string,"changed_at": string,"changed_by": string | null,"id": number,"new_status": Database["public"]['Enums']["attendance_status"],"old_status": Database["public"]['Enums']["attendance_status"] | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"attendance_id": string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_status": Database["public"]['Enums']["attendance_status"],"old_status"?: Database["public"]['Enums']["attendance_status"] | null,"reason"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"attendance_id"?: string,"changed_at"?: string,"changed_by"?: string | null,"id"?: never,"new_status"?: Database["public"]['Enums']["attendance_status"],"old_status"?: Database["public"]['Enums']["attendance_status"] | null,"reason"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_changes_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_changes_attendance_id_fkey"
      columns: ["attendance_id"]
isOneToOne: false
      referencedRelation: "attendances"
      referencedColumns: ["id"]
    }
                  ]
                },"attendances": {
                  Row: {
                    "academy_id": string,"checked_in_at": string,"id": string,"justification": string | null,"method": Database["public"]['Enums']["checkin_method"],"recorded_by": string | null,"session_id": string,"status": Database["public"]['Enums']["attendance_status"],"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"checked_in_at"?: string,"id"?: string,"justification"?: string | null,"method": Database["public"]['Enums']["checkin_method"],"recorded_by"?: string | null,"session_id": string,"status": Database["public"]['Enums']["attendance_status"],"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"checked_in_at"?: string,"id"?: string,"justification"?: string | null,"method"?: Database["public"]['Enums']["checkin_method"],"recorded_by"?: string | null,"session_id"?: string,"status"?: Database["public"]['Enums']["attendance_status"],"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendances_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendances_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "class_sessions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendances_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "academy_id": string | null,"action": string,"actor_user_id": string | null,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"metadata": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id"?: string | null,"action": string,"actor_user_id"?: string | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>
                  }
                  Update: {
                    "academy_id"?: string | null,"action"?: string,"actor_user_id"?: string | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: never,"metadata"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_events": {
                  Row: {
                    "error": string | null,"id": string,"payload": NonNullable<Json>,"processed_at": string | null,"provider": string,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"id": string,"payload": NonNullable<Json>,"processed_at"?: string | null,"provider": string,"received_at"?: string,"type": string
                  }
                  Update: {
                    "error"?: string | null,"id"?: string,"payload"?: NonNullable<Json>,"processed_at"?: string | null,"provider"?: string,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"class_enrollments": {
                  Row: {
                    "academy_id": string,"class_id": string,"ended_at": string | null,"enrolled_at": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"class_id": string,"ended_at"?: string | null,"enrolled_at"?: string,"student_id": string
                  }
                  Update: {
                    "academy_id"?: string,"class_id"?: string,"ended_at"?: string | null,"enrolled_at"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_enrollments_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_enrollments_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_enrollments_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"class_schedules": {
                  Row: {
                    "academy_id": string,"class_id": string,"created_at": string,"end_time": string,"id": string,"start_time": string,"valid_from": string,"valid_until": string | null,"weekday": number
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"class_id": string,"created_at"?: string,"end_time": string,"id"?: string,"start_time": string,"valid_from"?: string,"valid_until"?: string | null,"weekday": number
                  }
                  Update: {
                    "academy_id"?: string,"class_id"?: string,"created_at"?: string,"end_time"?: string,"id"?: string,"start_time"?: string,"valid_from"?: string,"valid_until"?: string | null,"weekday"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_schedules_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_schedules_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    }
                  ]
                },"class_sessions": {
                  Row: {
                    "academy_id": string,"cancel_reason": string | null,"class_id": string,"closed_at": string | null,"created_at": string,"ends_at": string,"id": string,"instructor_user_id": string | null,"is_special": boolean,"rescheduled_from": string | null,"schedule_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["session_status"],"title": string | null,"unit_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"cancel_reason"?: string | null,"class_id": string,"closed_at"?: string | null,"created_at"?: string,"ends_at": string,"id"?: string,"instructor_user_id"?: string | null,"is_special"?: boolean,"rescheduled_from"?: string | null,"schedule_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["session_status"],"title"?: string | null,"unit_id"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"cancel_reason"?: string | null,"class_id"?: string,"closed_at"?: string | null,"created_at"?: string,"ends_at"?: string,"id"?: string,"instructor_user_id"?: string | null,"is_special"?: boolean,"rescheduled_from"?: string | null,"schedule_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["session_status"],"title"?: string | null,"unit_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "class_sessions_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_class_id_fkey"
      columns: ["class_id"]
isOneToOne: false
      referencedRelation: "classes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_schedule_id_fkey"
      columns: ["schedule_id"]
isOneToOne: false
      referencedRelation: "class_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "class_sessions_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"classes": {
                  Row: {
                    "academy_id": string,"active": boolean,"age_group": string,"capacity": number | null,"color": string,"created_at": string,"description": string | null,"id": string,"instructor_user_id": string | null,"level": string,"max_age": number | null,"min_age": number | null,"modality_id": string | null,"name": string,"unit_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"active"?: boolean,"age_group"?: string,"capacity"?: number | null,"color"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"instructor_user_id"?: string | null,"level"?: string,"max_age"?: number | null,"min_age"?: number | null,"modality_id"?: string | null,"name": string,"unit_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"active"?: boolean,"age_group"?: string,"capacity"?: number | null,"color"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"instructor_user_id"?: string | null,"level"?: string,"max_age"?: number | null,"min_age"?: number | null,"modality_id"?: string | null,"name"?: string,"unit_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "classes_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_modality_id_fkey"
      columns: ["modality_id"]
isOneToOne: false
      referencedRelation: "modalities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "classes_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"consents": {
                  Row: {
                    "academy_id": string,"created_at": string,"document_version": string | null,"granted": boolean,"granted_by_name": string,"granted_by_user_id": string | null,"id": string,"method": string,"student_id": string,"type": Database["public"]['Enums']["consent_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"document_version"?: string | null,"granted": boolean,"granted_by_name": string,"granted_by_user_id"?: string | null,"id"?: string,"method"?: string,"student_id": string,"type": Database["public"]['Enums']["consent_type"]
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"document_version"?: string | null,"granted"?: boolean,"granted_by_name"?: string,"granted_by_user_id"?: string | null,"id"?: string,"method"?: string,"student_id"?: string,"type"?: Database["public"]['Enums']["consent_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "consents_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"event_registrations": {
                  Row: {
                    "academy_id": string,"created_at": string,"event_id": string,"id": string,"registered_by": string | null,"status": Database["public"]['Enums']["registration_status"],"student_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"event_id": string,"id"?: string,"registered_by"?: string | null,"status": Database["public"]['Enums']["registration_status"],"student_id": string,"updated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"event_id"?: string,"id"?: string,"registered_by"?: string | null,"status"?: Database["public"]['Enums']["registration_status"],"student_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_registrations_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_registrations_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "academy_id": string,"cancelled_at": string | null,"capacity": number | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"description": string | null,"ends_at": string | null,"id": string,"location": string | null,"price_cents": number | null,"registration_deadline": string | null,"registration_open": boolean,"starts_at": string,"title": string,"type": Database["public"]['Enums']["event_type"],"unit_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"cancelled_at"?: string | null,"capacity"?: number | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"price_cents"?: number | null,"registration_deadline"?: string | null,"registration_open"?: boolean,"starts_at": string,"title": string,"type"?: Database["public"]['Enums']["event_type"],"unit_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "academy_id"?: string,"cancelled_at"?: string | null,"capacity"?: number | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"ends_at"?: string | null,"id"?: string,"location"?: string | null,"price_cents"?: number | null,"registration_deadline"?: string | null,"registration_open"?: boolean,"starts_at"?: string,"title"?: string,"type"?: Database["public"]['Enums']["event_type"],"unit_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "academy_id": string,"accepted_at": string | null,"accepted_by": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"revoked_at": string | null,"roles": (Database["public"]['Enums']["app_role"])[],"student_id": string | null,"token_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"roles": (Database["public"]['Enums']["app_role"])[],"student_id"?: string | null,"token_hash": string
                  }
                  Update: {
                    "academy_id"?: string,"accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"roles"?: (Database["public"]['Enums']["app_role"])[],"student_id"?: string | null,"token_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "academy_id": string,"created_at": string,"id": string,"roles": (Database["public"]['Enums']["app_role"])[],"status": Database["public"]['Enums']["membership_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"id"?: string,"roles": (Database["public"]['Enums']["app_role"])[],"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"id"?: string,"roles"?: (Database["public"]['Enums']["app_role"])[],"status"?: Database["public"]['Enums']["membership_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"modalities": {
                  Row: {
                    "academy_id": string,"color": string,"created_at": string,"id": string,"kind": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"color"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"name": string
                  }
                  Update: {
                    "academy_id"?: string,"color"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "modalities_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "academy_id": string | null,"body": string,"created_at": string,"dedupe_key": string | null,"id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id"?: string | null,"body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "academy_id"?: string | null,"body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"platform_admins": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"post_comments": {
                  Row: {
                    "academy_id": string,"author_user_id": string,"body": string,"created_at": string,"deleted_at": string | null,"id": string,"post_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"author_user_id": string,"body": string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"post_id": string
                  }
                  Update: {
                    "academy_id"?: string,"author_user_id"?: string,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"post_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_comments_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_comments_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"post_media": {
                  Row: {
                    "academy_id": string,"created_at": string,"id": string,"mime_type": string,"position": number,"post_id": string,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"id"?: string,"mime_type": string,"position"?: number,"post_id": string,"storage_path": string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"id"?: string,"mime_type"?: string,"position"?: number,"post_id"?: string,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_media_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_media_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"post_reactions": {
                  Row: {
                    "academy_id": string,"created_at": string,"post_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"post_id": string,"user_id": string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"post_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "post_reactions_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "post_reactions_post_id_fkey"
      columns: ["post_id"]
isOneToOne: false
      referencedRelation: "posts"
      referencedColumns: ["id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "academy_id": string,"arena_approved": boolean,"author_user_id": string,"body": string,"created_at": string,"deleted_at": string | null,"id": string,"pinned": boolean,"updated_at": string,"visibility": Database["public"]['Enums']["post_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"arena_approved"?: boolean,"author_user_id": string,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"pinned"?: boolean,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["post_visibility"]
                  }
                  Update: {
                    "academy_id"?: string,"arena_approved"?: boolean,"author_user_id"?: string,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"pinned"?: boolean,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["post_visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string | null,"full_name": string,"id": string,"locale": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"full_name"?: string,"id": string,"locale"?: string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string | null,"full_name"?: string,"id"?: string,"locale"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"promotions": {
                  Row: {
                    "academy_id": string,"ceremony_id": string | null,"created_at": string,"degree": number,"id": string,"is_initial": boolean,"modality_id": string,"notes": string | null,"promoted_at": string,"promoted_by": string | null,"rank_id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"ceremony_id"?: string | null,"created_at"?: string,"degree"?: number,"id"?: string,"is_initial"?: boolean,"modality_id": string,"notes"?: string | null,"promoted_at"?: string,"promoted_by"?: string | null,"rank_id": string,"student_id": string
                  }
                  Update: {
                    "academy_id"?: string,"ceremony_id"?: string | null,"created_at"?: string,"degree"?: number,"id"?: string,"is_initial"?: boolean,"modality_id"?: string,"notes"?: string | null,"promoted_at"?: string,"promoted_by"?: string | null,"rank_id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "promotions_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_modality_id_fkey"
      columns: ["modality_id"]
isOneToOne: false
      referencedRelation: "modalities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_rank_id_fkey"
      columns: ["rank_id"]
isOneToOne: false
      referencedRelation: "ranks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"ranks": {
                  Row: {
                    "academy_id": string,"audience": string,"bar_color": string | null,"color_primary": string,"color_secondary": string | null,"created_at": string,"id": string,"max_age": number | null,"max_degrees": number,"min_age": number | null,"min_classes": number | null,"min_months": number | null,"modality_id": string,"name": string,"position": number,"requirements": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"audience"?: string,"bar_color"?: string | null,"color_primary": string,"color_secondary"?: string | null,"created_at"?: string,"id"?: string,"max_age"?: number | null,"max_degrees"?: number,"min_age"?: number | null,"min_classes"?: number | null,"min_months"?: number | null,"modality_id": string,"name": string,"position": number,"requirements"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"audience"?: string,"bar_color"?: string | null,"color_primary"?: string,"color_secondary"?: string | null,"created_at"?: string,"id"?: string,"max_age"?: number | null,"max_degrees"?: number,"min_age"?: number | null,"min_classes"?: number | null,"min_months"?: number | null,"modality_id"?: string,"name"?: string,"position"?: number,"requirements"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ranks_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ranks_modality_id_fkey"
      columns: ["modality_id"]
isOneToOne: false
      referencedRelation: "modalities"
      referencedColumns: ["id"]
    }
                  ]
                },"saas_plans": {
                  Row: {
                    "code": string,"created_at": string,"currency": string,"description": string,"features": (string)[],"id": string,"is_public": boolean,"limits": NonNullable<Json>,"name": string,"price_monthly_cents": number,"price_yearly_cents": number,"sort_order": number,"stripe_price_monthly_id": string | null,"stripe_price_yearly_id": string | null,"trial_days": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"currency"?: string,"description"?: string,"features"?: (string)[],"id"?: string,"is_public"?: boolean,"limits"?: NonNullable<Json>,"name": string,"price_monthly_cents"?: number,"price_yearly_cents"?: number,"sort_order"?: number,"stripe_price_monthly_id"?: string | null,"stripe_price_yearly_id"?: string | null,"trial_days"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"currency"?: string,"description"?: string,"features"?: (string)[],"id"?: string,"is_public"?: boolean,"limits"?: NonNullable<Json>,"name"?: string,"price_monthly_cents"?: number,"price_yearly_cents"?: number,"sort_order"?: number,"stripe_price_monthly_id"?: string | null,"stripe_price_yearly_id"?: string | null,"trial_days"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"student_guardians": {
                  Row: {
                    "academy_id": string,"created_at": string,"email": string | null,"guardian_user_id": string | null,"id": string,"is_legal_guardian": boolean,"name": string,"phone": string | null,"relationship": string | null,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"created_at"?: string,"email"?: string | null,"guardian_user_id"?: string | null,"id"?: string,"is_legal_guardian"?: boolean,"name": string,"phone"?: string | null,"relationship"?: string | null,"student_id": string
                  }
                  Update: {
                    "academy_id"?: string,"created_at"?: string,"email"?: string | null,"guardian_user_id"?: string | null,"id"?: string,"is_legal_guardian"?: boolean,"name"?: string,"phone"?: string | null,"relationship"?: string | null,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_guardians_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_guardians_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_notes": {
                  Row: {
                    "academy_id": string,"author_user_id": string | null,"body": string,"created_at": string,"id": string,"student_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"author_user_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"student_id": string
                  }
                  Update: {
                    "academy_id"?: string,"author_user_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"student_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_notes_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_notes_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"students": {
                  Row: {
                    "academy_id": string,"address": string | null,"birth_date": string | null,"created_at": string,"display_name": string | null,"email": string | null,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"enrolled_at": string,"full_name": string,"id": string,"phone": string | null,"photo_path": string | null,"status": Database["public"]['Enums']["student_status"],"unit_id": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"address"?: string | null,"birth_date"?: string | null,"created_at"?: string,"display_name"?: string | null,"email"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"enrolled_at"?: string,"full_name": string,"id"?: string,"phone"?: string | null,"photo_path"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"unit_id"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"address"?: string | null,"birth_date"?: string | null,"created_at"?: string,"display_name"?: string | null,"email"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"enrolled_at"?: string,"full_name"?: string,"id"?: string,"phone"?: string | null,"photo_path"?: string | null,"status"?: Database["public"]['Enums']["student_status"],"unit_id"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "students_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "students_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "academy_id": string,"address": string | null,"city": string | null,"created_at": string,"id": string,"is_primary": boolean,"name": string,"timezone": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "academy_id": string,"address"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"name": string,"timezone"?: string | null
                  }
                  Update: {
                    "academy_id"?: string,"address"?: string | null,"city"?: string | null,"created_at"?: string,"id"?: string,"is_primary"?: boolean,"name"?: string,"timezone"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "current_consents": {
                  Row: {
                    "academy_id": string,"created_at": string,"granted": boolean,"granted_by_name": string,"student_id": string,"type": Database["public"]['Enums']["consent_type"]
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "consents_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consents_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                },"student_current_ranks": {
                  Row: {
                    "academy_id": string,"degree": number,"modality_id": string,"promoted_at": string,"rank_id": string,"student_id": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "promotions_academy_id_fkey"
      columns: ["academy_id"]
isOneToOne: false
      referencedRelation: "academies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_modality_id_fkey"
      columns: ["modality_id"]
isOneToOne: false
      referencedRelation: "modalities"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_rank_id_fkey"
      columns: ["rank_id"]
isOneToOne: false
      referencedRelation: "ranks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "promotions_student_id_fkey"
      columns: ["student_id"]
isOneToOne: false
      referencedRelation: "students"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "academy_birthdays":
{ Args: { "p_academy": string,"p_days"?: number }; Returns: {
              "days_until": number,"display_name": string,"full_name": string,"next_birthday": string,"photo_path": string,"student_id": string,"turning": number
            }[]
                           },
"academy_dashboard":
{ Args: { "p_academy": string }; Returns: Json
                           },
"academy_features":
{ Args: { "p_academy": string }; Returns: (string)[]
                           },
"academy_has_feature":
{ Args: { "p_academy": string,"p_feature": string }; Returns: boolean
                           },
"academy_limit":
{ Args: { "p_academy": string,"p_key": string }; Returns: number
                           },
"academy_recent_promotions":
{ Args: { "p_academy": string,"p_days"?: number }; Returns: {
              "bar_color": string,"color_primary": string,"color_secondary": string,"degree": number,"modality_name": string,"promoted_at": string,"promotion_id": string,"rank_name": string,"student_id": string,"student_name": string
            }[]
                           },
"academy_students_overview":
{ Args: { "p_academy": string }; Returns: {
              "bar_color": string,"birth_date": string,"color_primary": string,"color_secondary": string,"degree": number,"display_name": string,"email": string,"enrolled_at": string,"full_name": string,"guardians": number,"has_account": boolean,"id": string,"last_present_at": string,"max_degrees": number,"phone": string,"photo_path": string,"rank_name": string,"status": Database["public"]['Enums']["student_status"]
            }[]
                           },
"accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"admin_academies":
{ Args: Record<PropertyKey, never>; Returns: {
              "country": string,"created_at": string,"id": string,"last_activity": string,"members": number,"name": string,"plan_code": string,"plan_name": string,"slug": string,"status": Database["public"]['Enums']["academy_status"],"students": number,"subscription_status": Database["public"]['Enums']["subscription_status"],"trial_ends_at": string
            }[]
                           },
"admin_platform_metrics":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_set_academy_status":
{ Args: { "p_academy": string,"p_reason": string,"p_status": Database["public"]['Enums']["academy_status"] }; Returns: undefined
                           },
"arena_checkin_token":
{ Args: { "p_display": string }; Returns: string
                           },
"arena_claim_pairing":
{ Args: { "p_academy": string,"p_code": string,"p_name": string,"p_unit"?: string }; Returns: string
                           },
"arena_display_auth":
{ Args: { "p_token": string }; Returns: {
              "academy_id": string,"command": Json,"command_seq": number,"display_id": string,"effects_enabled": boolean,"playlist_id": string
            }[]
                           },
"arena_pairing_status":
{ Args: { "p_code": string,"p_secret": string }; Returns: {
              "display_id": string,"status": string
            }[]
                           },
"arena_send_command":
{ Args: { "p_command": Json,"p_display": string }; Returns: number
                           },
"arena_start_pairing":
{ Args: Record<PropertyKey, never>; Returns: {
              "code": string,"expires_at": string,"secret": string
            }[]
                           },
"audit":
{ Args: { "p_academy": string,"p_action": string,"p_entity": string,"p_entity_id": string,"p_metadata"?: Json }; Returns: undefined
                           },
"birthday_in_year":
{ Args: { "p_birth": string,"p_year": number }; Returns: string
                           },
"can_act_for_student":
{ Args: { "p_student": string }; Returns: boolean
                           },
"can_read_post":
{ Args: { "p_post": string }; Returns: boolean
                           },
"can_view_student":
{ Args: { "p_student": string }; Returns: boolean
                           },
"cancel_event_registration":
{ Args: { "p_event": string,"p_student": string }; Returns: undefined
                           },
"cancel_session":
{ Args: { "p_reason": string,"p_session": string }; Returns: undefined
                           },
"checkin_current_window":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"checkin_from_app":
{ Args: { "p_session": string,"p_student"?: string }; Returns: Json
                           },
"checkin_sign":
{ Args: { "p_academy": string,"p_kind": string,"p_ref": string,"p_window": number }; Returns: string
                           },
"checkin_with_token":
{ Args: { "p_session"?: string,"p_student"?: string,"p_token": string }; Returns: Json
                           },
"close_session":
{ Args: { "p_mark_absent"?: boolean,"p_session": string }; Returns: number
                           },
"create_academy":
{ Args: { "p_country"?: string,"p_currency"?: string,"p_locale"?: string,"p_name": string,"p_slug": string,"p_timezone"?: string }; Returns: string
                           },
"create_invitation":
{ Args: { "p_academy": string,"p_email": string,"p_roles": (Database["public"]['Enums']["app_role"])[],"p_student"?: string }; Returns: string
                           },
"current_roles":
{ Args: { "p_academy": string }; Returns: (Database["public"]['Enums']["app_role"])[]
                           },
"eligible_checkin_sessions":
{ Args: { "p_academy": string,"p_student": string }; Returns: {
              "class_name": string,"ends_at": string,"enrolled": boolean,"session_id": string,"starts_at": string
            }[]
                           },
"ensure_default_playlist":
{ Args: { "p_academy": string }; Returns: string
                           },
"generate_class_sessions":
{ Args: { "p_academy": string,"p_from": string,"p_to": string }; Returns: number
                           },
"get_invitation":
{ Args: { "p_token": string }; Returns: {
              "academy_name": string,"academy_slug": string,"email": string,"roles": (Database["public"]['Enums']["app_role"])[],"student_name": string,"valid": boolean
            }[]
                           },
"graduation_readiness":
{ Args: { "p_academy": string }; Returns: {
              "bar_color": string,"classes_since": number,"color_primary": string,"color_secondary": string,"degree": number,"full_name": string,"max_degrees": number,"min_classes": number,"min_months": number,"modality_id": string,"modality_name": string,"months_in_rank": number,"rank_id": string,"rank_name": string,"since": string,"student_id": string
            }[]
                           },
"has_consent":
{ Args: { "p_student": string,"p_type": Database["public"]['Enums']["consent_type"] }; Returns: boolean
                           },
"has_role":
{ Args: { "p_academy": string,"p_roles": (Database["public"]['Enums']["app_role"])[] }; Returns: boolean
                           },
"is_guardian_of":
{ Args: { "p_student": string }; Returns: boolean
                           },
"is_manager":
{ Args: { "p_academy": string }; Returns: boolean
                           },
"is_member":
{ Args: { "p_academy": string }; Returns: boolean
                           },
"is_platform_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_service":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: { "p_academy": string }; Returns: boolean
                           },
"is_trusted_context":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_checkin_token":
{ Args: { "p_kind": string,"p_ref": string,"p_static"?: boolean }; Returns: string
                           },
"mark_notifications_read":
{ Args: { "p_academy": string }; Returns: undefined
                           },
"notify":
{ Args: { "p_academy": string,"p_body": string,"p_dedupe_key"?: string,"p_kind": string,"p_link"?: string,"p_title": string,"p_user": string }; Returns: undefined
                           },
"notify_session_students":
{ Args: { "p_body": string,"p_kind": string,"p_link": string,"p_session": string,"p_title": string }; Returns: undefined
                           },
"notify_student":
{ Args: { "p_body": string,"p_dedupe": string,"p_kind": string,"p_link": string,"p_student": string,"p_title": string }; Returns: undefined
                           },
"record_checkin":
{ Args: { "p_method": Database["public"]['Enums']["checkin_method"],"p_session": string,"p_student": string }; Returns: Json
                           },
"register_for_event":
{ Args: { "p_event": string,"p_student": string }; Returns: Database["public"]['Enums']["registration_status"]
                           },
"reschedule_session":
{ Args: { "p_ends_at": string,"p_session": string,"p_starts_at": string }; Returns: string
                           },
"resolve_checkin_student":
{ Args: { "p_academy": string,"p_student": string }; Returns: string
                           },
"session_roster":
{ Args: { "p_session": string }; Returns: {
              "attendance_id": string,"checked_in_at": string,"display_name": string,"enrolled": boolean,"full_name": string,"justification": string,"method": Database["public"]['Enums']["checkin_method"],"photo_path": string,"status": Database["public"]['Enums']["attendance_status"],"student_id": string
            }[]
                           },
"set_member_roles":
{ Args: { "p_membership": string,"p_roles": (Database["public"]['Enums']["app_role"])[],"p_status"?: Database["public"]['Enums']["membership_status"] }; Returns: undefined
                           },
"setting_bool":
{ Args: { "p_academy": string,"p_default": boolean,"p_key": string }; Returns: boolean
                           },
"setting_int":
{ Args: { "p_academy": string,"p_default": number,"p_key": string }; Returns: number
                           },
"shares_academy":
{ Args: { "p_user": string }; Returns: boolean
                           },
"student_in_academy":
{ Args: { "p_academy": string,"p_student": string }; Returns: boolean
                           },
"student_stats":
{ Args: { "p_student": string }; Returns: Json
                           },
"team_members":
{ Args: { "p_academy": string }; Returns: {
              "created_at": string,"display_name": string,"email": string,"full_name": string,"membership_id": string,"roles": (Database["public"]['Enums']["app_role"])[],"status": Database["public"]['Enums']["membership_status"],"user_id": string
            }[]
                           },
"try_uuid":
{ Args: { "p": string }; Returns: string
                           }
          }
          Enums: {
            "academy_status": "active"|"suspended"|"cancelled","app_role": "owner"|"admin"|"instructor"|"student"|"guardian","attendance_status": "present"|"absent"|"excused"|"cancelled"|"pending","checkin_method": "qr_academy"|"qr_session"|"app"|"instructor"|"manual","consent_type": "image"|"ai_processing"|"arena_display"|"community"|"communication"|"event_participation","event_type": "seminar"|"competition"|"graduation"|"special_class"|"open_mat"|"camp"|"workshop"|"party"|"other","membership_status": "active"|"disabled","post_visibility": "academy"|"staff","registration_status": "registered"|"waitlisted"|"cancelled"|"attended","session_status": "scheduled"|"completed"|"cancelled","student_status": "active"|"trial"|"paused"|"inactive","subscription_status": "trialing"|"active"|"past_due"|"canceled"|"incomplete"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "academy_status": ["active", "suspended", "cancelled"],"app_role": ["owner", "admin", "instructor", "student", "guardian"],"attendance_status": ["present", "absent", "excused", "cancelled", "pending"],"checkin_method": ["qr_academy", "qr_session", "app", "instructor", "manual"],"consent_type": ["image", "ai_processing", "arena_display", "community", "communication", "event_participation"],"event_type": ["seminar", "competition", "graduation", "special_class", "open_mat", "camp", "workshop", "party", "other"],"membership_status": ["active", "disabled"],"post_visibility": ["academy", "staff"],"registration_status": ["registered", "waitlisted", "cancelled", "attended"],"session_status": ["scheduled", "completed", "cancelled"],"student_status": ["active", "trial", "paused", "inactive"],"subscription_status": ["trialing", "active", "past_due", "canceled", "incomplete"]
          }
        }
} as const
