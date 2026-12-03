```mermaid
erDiagram

  "users" {
    String id "PK"
    String email 
    String password_hash 
    String name "nullable"
    String timezone 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "goals" {
    String id "PK"
    String user_id 
    String title 
    String description "nullable"
    String timezone "nullable"
    Boolean is_archived 
    DateTime created_at 
    DateTime updated_at 
    }
  

  "check_ins" {
    String id "PK"
    String goal_id 
    DateTime date 
    String note "nullable"
    DateTime created_at 
    }
  

  "refresh_tokens" {
    String id "PK"
    String user_id 
    String token_hash 
    DateTime expires_at 
    DateTime revoked_at "nullable"
    DateTime created_at 
    }
  
    "goals" }o--|| "users" : "user"
    "check_ins" }o--|| "goals" : "goal"
    "refresh_tokens" }o--|| "users" : "user"
```
