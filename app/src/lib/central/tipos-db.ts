// GENERADO por central/scripts/tipos.sh (supabase gen types --lang typescript, local). No editar a mano.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "actividad": {
                  Row: {
                    "clave_nombre": string | null,"cliente_id": string | null,"creado_en": string,"detalle": Json | null,"donde": string,"eliminado_en": string | null,"id": string,"persona_id": string | null,"quien": string,"resultado": string,"rol": string | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clave_nombre"?: string | null,"cliente_id"?: string | null,"creado_en"?: string,"detalle"?: Json | null,"donde": string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string | null,"quien": string,"resultado": string,"rol"?: string | null,"tipo": string
                  }
                  Update: {
                    "clave_nombre"?: string | null,"cliente_id"?: string | null,"creado_en"?: string,"detalle"?: Json | null,"donde"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string | null,"quien"?: string,"resultado"?: string,"rol"?: string | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "actividad_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "actividad_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"ajuste_global": {
                  Row: {
                    "creado_en": string,"eliminado_en": string | null,"id": string,"meta_clips_dia": number,"meta_trials_dia": number,"tarifa_por_mil": number,"trials_cuentan_pago": boolean,"ubicacion_modo": string,"umbral_pegando": number
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"meta_clips_dia"?: number,"meta_trials_dia"?: number,"tarifa_por_mil"?: number,"trials_cuentan_pago"?: boolean,"ubicacion_modo"?: string,"umbral_pegando"?: number
                  }
                  Update: {
                    "creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"meta_clips_dia"?: number,"meta_trials_dia"?: number,"tarifa_por_mil"?: number,"trials_cuentan_pago"?: boolean,"ubicacion_modo"?: string,"umbral_pegando"?: number
                  }
                  Relationships: [
                    
                  ]
                },"bruto_enlace": {
                  Row: {
                    "cliente_id": string,"creado_en": string,"eliminado_en": string | null,"id": string,"persona_id": string,"titulo": string | null,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id": string,"titulo"?: string | null,"url": string
                  }
                  Update: {
                    "cliente_id"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string,"titulo"?: string | null,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "bruto_enlace_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "bruto_enlace_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"cliente": {
                  Row: {
                    "creado_en": string,"datos_marca": NonNullable<Json>,"eliminado_en": string | null,"id": string,"logo_url": string | null,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"datos_marca"?: NonNullable<Json>,"eliminado_en"?: string | null,"id"?: string,"logo_url"?: string | null,"nombre": string
                  }
                  Update: {
                    "creado_en"?: string,"datos_marca"?: NonNullable<Json>,"eliminado_en"?: string | null,"id"?: string,"logo_url"?: string | null,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"conexion_zernio": {
                  Row: {
                    "actualizado_en": string,"creado_en": string,"eliminado_en": string | null,"id": string,"persona_id": string,"secreto_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id": string,"secreto_id": string
                  }
                  Update: {
                    "actualizado_en"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string,"secreto_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conexion_zernio_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: true
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"cuenta_social": {
                  Row: {
                    "cliente_id": string,"clipper_id": string | null,"compartida": boolean,"creado_en": string,"eliminado_en": string | null,"id": string,"red": string,"ubicacion": Json | null,"usuario": string,"zernio_cuenta_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"clipper_id"?: string | null,"compartida"?: boolean,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"red": string,"ubicacion"?: Json | null,"usuario": string,"zernio_cuenta_id"?: string | null
                  }
                  Update: {
                    "cliente_id"?: string,"clipper_id"?: string | null,"compartida"?: boolean,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"red"?: string,"ubicacion"?: Json | null,"usuario"?: string,"zernio_cuenta_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "cuenta_social_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cuenta_social_clipper_id_fkey"
      columns: ["clipper_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"encargo": {
                  Row: {
                    "actualizado_en": string,"cliente_id": string,"creado_en": string,"datos": NonNullable<Json>,"ejecuta": string,"eliminado_en": string | null,"estado": string,"id": string,"pedido_por": string,"resultado": Json | null,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"cliente_id": string,"creado_en"?: string,"datos"?: NonNullable<Json>,"ejecuta": string,"eliminado_en"?: string | null,"estado"?: string,"id"?: string,"pedido_por": string,"resultado"?: Json | null,"tipo": string
                  }
                  Update: {
                    "actualizado_en"?: string,"cliente_id"?: string,"creado_en"?: string,"datos"?: NonNullable<Json>,"ejecuta"?: string,"eliminado_en"?: string | null,"estado"?: string,"id"?: string,"pedido_por"?: string,"resultado"?: Json | null,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "encargo_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "encargo_ejecuta_fkey"
      columns: ["ejecuta"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "encargo_pedido_por_fkey"
      columns: ["pedido_por"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"error_app": {
                  Row: {
                    "arreglado_en": string | null,"cliente_id": string | null,"codigo": string | null,"creado_en": string,"eliminado_en": string | null,"id": string,"persona_id": string | null,"sitio": string,"texto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "arreglado_en"?: string | null,"cliente_id"?: string | null,"codigo"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string | null,"sitio": string,"texto": string
                  }
                  Update: {
                    "arreglado_en"?: string | null,"cliente_id"?: string | null,"codigo"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"persona_id"?: string | null,"sitio"?: string,"texto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "error_app_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "error_app_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"evento_clip": {
                  Row: {
                    "cliente_id": string,"clip_id": string,"creado_en": string,"eliminado_en": string | null,"id": string,"ocurrido_en": string,"persona_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"clip_id": string,"creado_en"?: string,"eliminado_en"?: string | null,"id": string,"ocurrido_en"?: string,"persona_id": string,"tipo": string
                  }
                  Update: {
                    "cliente_id"?: string,"clip_id"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"id"?: string,"ocurrido_en"?: string,"persona_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "evento_clip_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "evento_clip_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"membresia": {
                  Row: {
                    "cliente_id": string,"creado_en": string,"eliminado_en": string | null,"en_prueba": boolean,"id": string,"persona_id": string,"responsable_id": string | null,"rol": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"creado_en"?: string,"eliminado_en"?: string | null,"en_prueba"?: boolean,"id"?: string,"persona_id": string,"responsable_id"?: string | null,"rol": string
                  }
                  Update: {
                    "cliente_id"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"en_prueba"?: boolean,"id"?: string,"persona_id"?: string,"responsable_id"?: string | null,"rol"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "membresia_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membresia_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "membresia_responsable_id_fkey"
      columns: ["responsable_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"metrica": {
                  Row: {
                    "comentarios": number,"compartidos": number,"creado_en": string,"eliminado_en": string | null,"guardados": number | null,"id": string,"leida_en": string,"likes": number,"publicacion_id": string,"retencion": number | null,"vistas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "comentarios"?: number,"compartidos"?: number,"creado_en"?: string,"eliminado_en"?: string | null,"guardados"?: number | null,"id": string,"leida_en": string,"likes"?: number,"publicacion_id": string,"retencion"?: number | null,"vistas"?: number
                  }
                  Update: {
                    "comentarios"?: number,"compartidos"?: number,"creado_en"?: string,"eliminado_en"?: string | null,"guardados"?: number | null,"id"?: string,"leida_en"?: string,"likes"?: number,"publicacion_id"?: string,"retencion"?: number | null,"vistas"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "metrica_publicacion_id_fkey"
      columns: ["publicacion_id"]
isOneToOne: false
      referencedRelation: "publicacion"
      referencedColumns: ["id"]
    }
                  ]
                },"pago_mes": {
                  Row: {
                    "cerrado_en": string | null,"cliente_id": string,"clipper_id": string,"creado_en": string,"eliminado_en": string | null,"estado": string,"id": string,"importe": number,"mes": string,"pagado_en": string | null,"publicaciones": number,"tarifa_por_mil": number,"vistas": number
                  }
                  ComputedFields: never
                  Insert: {
                    "cerrado_en"?: string | null,"cliente_id": string,"clipper_id": string,"creado_en"?: string,"eliminado_en"?: string | null,"estado"?: string,"id"?: string,"importe"?: number,"mes": string,"pagado_en"?: string | null,"publicaciones"?: number,"tarifa_por_mil": number,"vistas"?: number
                  }
                  Update: {
                    "cerrado_en"?: string | null,"cliente_id"?: string,"clipper_id"?: string,"creado_en"?: string,"eliminado_en"?: string | null,"estado"?: string,"id"?: string,"importe"?: number,"mes"?: string,"pagado_en"?: string | null,"publicaciones"?: number,"tarifa_por_mil"?: number,"vistas"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "pago_mes_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pago_mes_clipper_id_fkey"
      columns: ["clipper_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"persona": {
                  Row: {
                    "carpeta_drive": string | null,"creado_en": string,"eliminado_en": string | null,"email": string,"es_superadmin": boolean,"estado": string,"id": string,"nombre": string
                  }
                  ComputedFields: never
                  Insert: {
                    "carpeta_drive"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"email": string,"es_superadmin"?: boolean,"estado"?: string,"id": string,"nombre": string
                  }
                  Update: {
                    "carpeta_drive"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"email"?: string,"es_superadmin"?: boolean,"estado"?: string,"id"?: string,"nombre"?: string
                  }
                  Relationships: [
                    
                  ]
                },"publicacion": {
                  Row: {
                    "cliente_id": string,"creado_en": string,"cuenta_social_id": string,"eliminado_en": string | null,"estado": string,"huella_dhash": string,"id": string,"persona_id": string,"publicada_en": string | null,"tipo": string,"version_id": string,"zernio_post_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id": string,"creado_en"?: string,"cuenta_social_id": string,"eliminado_en"?: string | null,"estado": string,"huella_dhash": string,"id": string,"persona_id": string,"publicada_en"?: string | null,"tipo": string,"version_id": string,"zernio_post_id"?: string | null
                  }
                  Update: {
                    "cliente_id"?: string,"creado_en"?: string,"cuenta_social_id"?: string,"eliminado_en"?: string | null,"estado"?: string,"huella_dhash"?: string,"id"?: string,"persona_id"?: string,"publicada_en"?: string | null,"tipo"?: string,"version_id"?: string,"zernio_post_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "publicacion_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publicacion_cuenta_social_id_fkey"
      columns: ["cuenta_social_id"]
isOneToOne: false
      referencedRelation: "cuenta_social"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "publicacion_persona_id_fkey"
      columns: ["persona_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                },"solicitud_acceso": {
                  Row: {
                    "cliente_id": string | null,"creado_en": string,"eliminado_en": string | null,"email": string,"estado": string,"id": string,"nombre": string,"responsable_id": string | null,"rol": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cliente_id"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"email": string,"estado"?: string,"id"?: string,"nombre": string,"responsable_id"?: string | null,"rol"?: string | null
                  }
                  Update: {
                    "cliente_id"?: string | null,"creado_en"?: string,"eliminado_en"?: string | null,"email"?: string,"estado"?: string,"id"?: string,"nombre"?: string,"responsable_id"?: string | null,"rol"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "solicitud_acceso_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "cliente"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitud_acceso_responsable_id_fkey"
      columns: ["responsable_id"]
isOneToOne: false
      referencedRelation: "persona"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "aprobar_solicitud":
{ Args: { "cliente": string,"rol": string,"solicitud": string }; Returns: undefined
                           },
"calcular_pagos":
{ Args: { "mes": string }; Returns: undefined
                           },
"cerrar_mes":
{ Args: { "mes": string }; Returns: undefined
                           },
"comprobar_rol_dado":
{ Args: { "cliente": string,"rol": string }; Returns: undefined
                           },
"dar_membresia":
{ Args: { "cliente": string,"persona": string,"responsable": string,"rol": string }; Returns: undefined
                           },
"es_superadmin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"guardar_clave_zernio":
{ Args: { "clave": string }; Returns: undefined
                           },
"invitar":
{ Args: { "cliente": string,"email": string,"rol": string }; Returns: undefined
                           },
"leer_clave_zernio":
{ Args: { "persona": string }; Returns: string
                           },
"llama_servicio":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"marcar_pagado":
{ Args: { "pago": string }; Returns: undefined
                           },
"metas_hoy":
{ Args: { "persona": string,"zona"?: string }; Returns: {
              "clips": number,"meta_clips": number,"meta_trials": number,"trials": number
            }[]
                           },
"nuevo_ulid":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"primer_dia":
{ Args: { "mes": string }; Returns: string
                           },
"puede_dar_rol":
{ Args: { "cliente": string,"rol": string }; Returns: boolean
                           },
"responsable_para":
{ Args: { "cliente": string,"rol": string }; Returns: string
                           },
"resumen_clippers":
{ Args: { "cliente": string,"desde": string,"hasta": string }; Returns: {
              "clips": number,"cuentas": number,"en_prueba": boolean,"nombre": string,"persona_id": string,"trials": number,"vistas": number
            }[]
                           },
"rol_en":
{ Args: { "cliente": string }; Returns: string
                           },
"tomar_encargos":
{ Args: Record<PropertyKey, never>; Returns: {
              "actualizado_en": string,
"cliente_id": string,
"creado_en": string,
"datos": NonNullable<Json>,
"ejecuta": string,
"eliminado_en": string | null,
"estado": string,
"id": string,
"pedido_por": string,
"resultado": Json | null,
"tipo": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "encargo"
        isOneToOne: false
        isSetofReturn: true
      } },
"ve_todo_el_cliente":
{ Args: { "cliente": string }; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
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
            
          }
        }
} as const
