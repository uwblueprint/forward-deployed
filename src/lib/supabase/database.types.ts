
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "application_drafts": {
                  Row: {
                    "created_at": string,"responses": NonNullable<Json>,"updated_at": string,"volunteer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"responses"?: NonNullable<Json>,"updated_at"?: string,"volunteer_id": string
                  }
                  Update: {
                    "created_at"?: string,"responses"?: NonNullable<Json>,"updated_at"?: string,"volunteer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "application_drafts_volunteer_id_fkey"
      columns: ["volunteer_id"]
isOneToOne: true
      referencedRelation: "volunteers"
      referencedColumns: ["id"]
    }
                  ]
                },"application_note_entries": {
                  Row: {
                    "application_id": string,"author_id": string | null,"body": string,"created_at": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string
                  }
                  Update: {
                    "application_id"?: string,"author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "application_note_entries_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_note_entries_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"application_notes": {
                  Row: {
                    "application_id": string,"created_at": string,"internal_note": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"internal_note": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"internal_note"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "application_notes_application_id_fkey"
      columns: ["application_id"]
isOneToOne: true
      referencedRelation: "applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "application_notes_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"applications": {
                  Row: {
                    "applicant_message": string | null,"created_at": string,"id": string,"questions": NonNullable<Json>,"responses": NonNullable<Json>,"resume_file_name": string | null,"resume_file_size": number | null,"resume_path": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["volunteer_status"],"submitted_at": string,"updated_at": string,"volunteer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applicant_message"?: string | null,"created_at"?: string,"id"?: string,"questions"?: NonNullable<Json>,"responses"?: NonNullable<Json>,"resume_file_name"?: string | null,"resume_file_size"?: number | null,"resume_path"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["volunteer_status"],"submitted_at"?: string,"updated_at"?: string,"volunteer_id": string
                  }
                  Update: {
                    "applicant_message"?: string | null,"created_at"?: string,"id"?: string,"questions"?: NonNullable<Json>,"responses"?: NonNullable<Json>,"resume_file_name"?: string | null,"resume_file_size"?: number | null,"resume_path"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["volunteer_status"],"submitted_at"?: string,"updated_at"?: string,"volunteer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "applications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "applications_volunteer_id_fkey"
      columns: ["volunteer_id"]
isOneToOne: false
      referencedRelation: "volunteers"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity_id": string,"id": number,"new_value": string | null,"old_value": string | null,"organization_id": string,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity_id": string,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"organization_id": string,"reason"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string,"id"?: never,"new_value"?: string | null,"old_value"?: string | null,"organization_id"?: string,"reason"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"custom_fields": {
                  Row: {
                    "created_at": string,"description": string | null,"entity_type": string,"event_id": string | null,"field_name": string,"field_type": string,"id": string,"options": NonNullable<Json>,"organization_id": string,"position": number,"required": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"entity_type": string,"event_id"?: string | null,"field_name": string,"field_type": string,"id"?: string,"options"?: NonNullable<Json>,"organization_id": string,"position"?: number,"required"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"entity_type"?: string,"event_id"?: string | null,"field_name"?: string,"field_type"?: string,"id"?: string,"options"?: NonNullable<Json>,"organization_id"?: string,"position"?: number,"required"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "custom_fields_event_fkey"
      columns: ["event_id","organization_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "custom_fields_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"event_blasts": {
                  Row: {
                    "audience": string,"body": string,"created_at": string,"delivery_status": string,"error": string | null,"event_id": string,"id": string,"recipient_count": number | null,"sent_at": string | null,"sent_by": string | null,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"body": string,"created_at"?: string,"delivery_status"?: string,"error"?: string | null,"event_id": string,"id"?: string,"recipient_count"?: number | null,"sent_at"?: string | null,"sent_by"?: string | null,"subject": string
                  }
                  Update: {
                    "audience"?: string,"body"?: string,"created_at"?: string,"delivery_status"?: string,"error"?: string | null,"event_id"?: string,"id"?: string,"recipient_count"?: number | null,"sent_at"?: string | null,"sent_by"?: string | null,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_blasts_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_blasts_sent_by_fkey"
      columns: ["sent_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"event_documents": {
                  Row: {
                    "created_at": string,"event_id": string,"file_size": number | null,"id": string,"organization_id": string,"storage_path": string,"title": string,"uploaded_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"file_size"?: number | null,"id"?: string,"organization_id": string,"storage_path": string,"title": string,"uploaded_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"file_size"?: number | null,"id"?: string,"organization_id"?: string,"storage_path"?: string,"title"?: string,"uploaded_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_documents_event_fkey"
      columns: ["event_id","organization_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id","organization_id"]
    },{
      foreignKeyName: "event_documents_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"event_roles": {
                  Row: {
                    "created_at": string,"event_id": string,"id": string,"name": string,"position": number,"spots": number | null,"updated_at": string,"role_registration_count": number | null
                  }
                  ComputedFields: "role_registration_count"
                  Insert: {
                    "created_at"?: string,"event_id": string,"id"?: string,"name": string,"position"?: number,"spots"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"id"?: string,"name"?: string,"position"?: number,"spots"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_roles_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_series": {
                  Row: {
                    "created_at": string,"created_by": string | null,"frequency": string,"id": string,"occurrence_count": number | null,"organization_id": string,"until_date": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"frequency": string,"id"?: string,"occurrence_count"?: number | null,"organization_id": string,"until_date"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"frequency"?: string,"id"?: string,"occurrence_count"?: number | null,"organization_id"?: string,"until_date"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_series_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_series_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "additional_directions": string | null,"capacity": number | null,"category": string | null,"cover_image_path": string | null,"created_at": string,"description": string | null,"ends_at": string,"host_name": string | null,"id": string,"location": string | null,"organization_id": string,"registration_deadline": string | null,"requirements": string | null,"requires_approval": boolean,"series_id": string | null,"starts_at": string,"status": Database["public"]['Enums']["event_status"],"title": string,"updated_at": string,"waitlist_enabled": boolean,"waiver_path": string | null,"pending_count": number | null,"registration_count": number | null
                  }
                  ComputedFields: "pending_count" | "registration_count"
                  Insert: {
                    "additional_directions"?: string | null,"capacity"?: number | null,"category"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at": string,"host_name"?: string | null,"id"?: string,"location"?: string | null,"organization_id": string,"registration_deadline"?: string | null,"requirements"?: string | null,"requires_approval"?: boolean,"series_id"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["event_status"],"title": string,"updated_at"?: string,"waitlist_enabled"?: boolean,"waiver_path"?: string | null
                  }
                  Update: {
                    "additional_directions"?: string | null,"capacity"?: number | null,"category"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"description"?: string | null,"ends_at"?: string,"host_name"?: string | null,"id"?: string,"location"?: string | null,"organization_id"?: string,"registration_deadline"?: string | null,"requirements"?: string | null,"requires_approval"?: boolean,"series_id"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["event_status"],"title"?: string,"updated_at"?: string,"waitlist_enabled"?: boolean,"waiver_path"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_series_fkey"
      columns: ["series_id","organization_id"]
isOneToOne: false
      referencedRelation: "event_series"
      referencedColumns: ["id","organization_id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "created_at": string,"email": string,"expires_at": string,"id": string,"issued_by": string | null,"organization_id": string,"redeemed_at": string | null,"redeemed_by": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["app_role"],"token_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"expires_at": string,"id"?: string,"issued_by"?: string | null,"organization_id": string,"redeemed_at"?: string | null,"redeemed_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"token_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"issued_by"?: string | null,"organization_id"?: string,"redeemed_at"?: string | null,"redeemed_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["app_role"],"token_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_issued_by_fkey"
      columns: ["issued_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_redeemed_by_fkey"
      columns: ["redeemed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"organization_id": string,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"organization_id": string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"organization_id"?: string,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "auto_accept_applications": boolean,"contact_email": string | null,"created_at": string,"default_rejection_message": string | null,"estimated_review_time": string | null,"id": string,"logo_url": string | null,"name": string,"onboarding_image_path": string | null,"onboarding_tagline": string | null,"primary_color": string | null,"secondary_color": string | null,"settings": NonNullable<Json>,"updated_at": string,"waiver_path": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_accept_applications"?: boolean,"contact_email"?: string | null,"created_at"?: string,"default_rejection_message"?: string | null,"estimated_review_time"?: string | null,"id"?: string,"logo_url"?: string | null,"name": string,"onboarding_image_path"?: string | null,"onboarding_tagline"?: string | null,"primary_color"?: string | null,"secondary_color"?: string | null,"settings"?: NonNullable<Json>,"updated_at"?: string,"waiver_path"?: string | null
                  }
                  Update: {
                    "auto_accept_applications"?: boolean,"contact_email"?: string | null,"created_at"?: string,"default_rejection_message"?: string | null,"estimated_review_time"?: string | null,"id"?: string,"logo_url"?: string | null,"name"?: string,"onboarding_image_path"?: string | null,"onboarding_tagline"?: string | null,"primary_color"?: string | null,"secondary_color"?: string | null,"settings"?: NonNullable<Json>,"updated_at"?: string,"waiver_path"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"registrations": {
                  Row: {
                    "attendance_status": string | null,"created_at": string,"custom_responses": NonNullable<Json>,"event_id": string,"hours": number | null,"id": string,"questions": NonNullable<Json>,"reviewed_at": string | null,"reviewed_by": string | null,"role_id": string | null,"status": Database["public"]['Enums']["registration_status"],"updated_at": string,"volunteer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_status"?: string | null,"created_at"?: string,"custom_responses"?: NonNullable<Json>,"event_id": string,"hours"?: number | null,"id"?: string,"questions"?: NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"role_id"?: string | null,"status"?: Database["public"]['Enums']["registration_status"],"updated_at"?: string,"volunteer_id": string
                  }
                  Update: {
                    "attendance_status"?: string | null,"created_at"?: string,"custom_responses"?: NonNullable<Json>,"event_id"?: string,"hours"?: number | null,"id"?: string,"questions"?: NonNullable<Json>,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"role_id"?: string | null,"status"?: Database["public"]['Enums']["registration_status"],"updated_at"?: string,"volunteer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "registrations_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registrations_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "registrations_role_fkey"
      columns: ["role_id","event_id"]
isOneToOne: false
      referencedRelation: "event_roles"
      referencedColumns: ["id","event_id"]
    },{
      foreignKeyName: "registrations_volunteer_id_fkey"
      columns: ["volunteer_id"]
isOneToOne: false
      referencedRelation: "volunteers"
      referencedColumns: ["id"]
    }
                  ]
                },"signed_waivers": {
                  Row: {
                    "event_id": string | null,"file_name": string | null,"file_size": number | null,"id": string,"storage_path": string,"uploaded_at": string,"volunteer_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id"?: string | null,"file_name"?: string | null,"file_size"?: number | null,"id"?: string,"storage_path": string,"uploaded_at"?: string,"volunteer_id": string
                  }
                  Update: {
                    "event_id"?: string | null,"file_name"?: string | null,"file_size"?: number | null,"id"?: string,"storage_path"?: string,"uploaded_at"?: string,"volunteer_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "signed_waivers_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signed_waivers_volunteer_id_fkey"
      columns: ["volunteer_id"]
isOneToOne: false
      referencedRelation: "volunteers"
      referencedColumns: ["id"]
    }
                  ]
                },"users": {
                  Row: {
                    "created_at": string,"email": string | null,"first_name": string | null,"id": string,"last_name": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email"?: string | null,"first_name"?: string | null,"id": string,"last_name"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string | null,"first_name"?: string | null,"id"?: string,"last_name"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"volunteer_availability": {
                  Row: {
                    "shift": Database["public"]['Enums']["shift"],"volunteer_id": string,"weekday": Database["public"]['Enums']["weekday"]
                  }
                  ComputedFields: never
                  Insert: {
                    "shift": Database["public"]['Enums']["shift"],"volunteer_id": string,"weekday": Database["public"]['Enums']["weekday"]
                  }
                  Update: {
                    "shift"?: Database["public"]['Enums']["shift"],"volunteer_id"?: string,"weekday"?: Database["public"]['Enums']["weekday"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "volunteer_availability_volunteer_id_fkey"
      columns: ["volunteer_id"]
isOneToOne: false
      referencedRelation: "volunteers"
      referencedColumns: ["id"]
    }
                  ]
                },"volunteers": {
                  Row: {
                    "avatar_path": string | null,"bio": string | null,"consent_accepted_at": string | null,"created_at": string,"date_of_birth": string | null,"emergency_contact_name": string | null,"emergency_contact_phone": string | null,"emergency_contact_relationship": string | null,"id": string,"location": string | null,"notification_preferences": NonNullable<Json>,"organization_id": string | null,"phone": string | null,"skills": (string)[],"status": Database["public"]['Enums']["volunteer_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"bio"?: string | null,"consent_accepted_at"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"emergency_contact_relationship"?: string | null,"id"?: string,"location"?: string | null,"notification_preferences"?: NonNullable<Json>,"organization_id"?: string | null,"phone"?: string | null,"skills"?: (string)[],"status"?: Database["public"]['Enums']["volunteer_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"bio"?: string | null,"consent_accepted_at"?: string | null,"created_at"?: string,"date_of_birth"?: string | null,"emergency_contact_name"?: string | null,"emergency_contact_phone"?: string | null,"emergency_contact_relationship"?: string | null,"id"?: string,"location"?: string | null,"notification_preferences"?: NonNullable<Json>,"organization_id"?: string | null,"phone"?: string | null,"skills"?: (string)[],"status"?: Database["public"]['Enums']["volunteer_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "volunteers_organization_id_fkey"
      columns: ["organization_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "volunteers_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "users"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_invitation":
{ Args: { "invitee_email": string,"invitee_role"?: Database["public"]['Enums']["app_role"] }; Returns: {
              "invitation_id": string,"token": string
            }[]
                           },
"create_my_volunteer_profile":
{ Args: { "new_availability": Json,"new_date_of_birth": string,"new_location": string,"new_phone": string }; Returns: string
                           },
"decide_application":
{ Args: { "decision": Database["public"]['Enums']["volunteer_status"],"expected_status"?: Database["public"]['Enums']["volunteer_status"],"message"?: string,"note"?: string,"target_application_id": string }; Returns: {
              "applicant_message": string | null,
"created_at": string,
"id": string,
"questions": NonNullable<Json>,
"responses": NonNullable<Json>,
"resume_file_name": string | null,
"resume_file_size": number | null,
"resume_path": string | null,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": Database["public"]['Enums']["volunteer_status"],
"submitted_at": string,
"updated_at": string,
"volunteer_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "applications"
        isOneToOne: true
        isSetofReturn: false
      } },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket_id": string,"name": string
            }[]
                           },
"edit_applicant_message":
{ Args: { "message": string,"target_application_id": string }; Returns: {
              "applicant_message": string | null,
"created_at": string,
"id": string,
"questions": NonNullable<Json>,
"responses": NonNullable<Json>,
"resume_file_name": string | null,
"resume_file_size": number | null,
"resume_path": string | null,
"reviewed_at": string | null,
"reviewed_by": string | null,
"status": Database["public"]['Enums']["volunteer_status"],
"submitted_at": string,
"updated_at": string,
"volunteer_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "applications"
        isOneToOne: true
        isSetofReturn: false
      } },
"event_impact":
{ Args: { "target_event_id": string }; Returns: {
              "attended_count": number,"total_hours": number
            }[]
                           },
"pending_count":
{ Args: { "": Database["public"]['Tables']["events"]['Row'] }; Returns: { error: true } & "the function public.pending_count with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                           },
"record_blast_delivery":
{ Args: { "error_message"?: string,"outcome": string,"recipients"?: number,"target_blast_id": string }; Returns: {
              "audience": string,
"body": string,
"created_at": string,
"delivery_status": string,
"error": string | null,
"event_id": string,
"id": string,
"recipient_count": number | null,
"sent_at": string | null,
"sent_by": string | null,
"subject": string
            }
                          SetofOptions: {
        from: "*"
        to: "event_blasts"
        isOneToOne: true
        isSetofReturn: false
      } },
"redeem_invitation":
{ Args: { "invitation_token": string }; Returns: string
                           },
"registration_count":
{ Args: { "": Database["public"]['Tables']["events"]['Row'] }; Returns: { error: true } & "the function public.registration_count with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                           },
"reorder_custom_fields":
{ Args: { "ordered_ids": (string)[],"target_entity_type": string,"target_event_id"?: string }; Returns: undefined
                           },
"revoke_invitation":
{ Args: { "target_invitation_id": string }; Returns: undefined
                           },
"role_registration_count":
{ Args: { "": Database["public"]['Tables']["event_roles"]['Row'] }; Returns: { error: true } & "the function public.role_registration_count with parameter or with a single unnamed json/jsonb parameter, but no matches were found in the schema cache"
                           },
"set_user_role":
{ Args: { "new_role": Database["public"]['Enums']["app_role"],"target_user_id": string }; Returns: undefined
                           },
"update_my_onboarding_details":
{ Args: { "new_availability": Json,"new_date_of_birth"?: string,"new_location": string,"new_phone": string }; Returns: string
                           },
"update_volunteer_profile":
{ Args: { "new_availability": Json,"new_emergency_contact_name"?: string,"new_emergency_contact_phone"?: string,"new_emergency_contact_relationship"?: string,"new_location": string,"new_phone": string,"new_skills": (string)[],"target_volunteer_id": string }; Returns: string
                           },
"volunteer_last_active":
{ Args: { "target_volunteer_ids"?: (string)[] }; Returns: {
              "last_active": string,"volunteer_id": string
            }[]
                           }
          }
          Enums: {
            "app_role": "admin"|"manager"|"volunteer","event_status": "draft"|"published"|"cancelled"|"completed","registration_status": "registered"|"cancelled"|"pending"|"rejected","shift": "morning"|"afternoon"|"evening","volunteer_status": "pending"|"approved"|"rejected","weekday": "monday"|"tuesday"|"wednesday"|"thursday"|"friday"|"saturday"|"sunday"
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
  "public": {
          Enums: {
            "app_role": ["admin", "manager", "volunteer"],"event_status": ["draft", "published", "cancelled", "completed"],"registration_status": ["registered", "cancelled", "pending", "rejected"],"shift": ["morning", "afternoon", "evening"],"volunteer_status": ["pending", "approved", "rejected"],"weekday": ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]
          }
        }
} as const
