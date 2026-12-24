import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { pool } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { logActivity } from '../utils.js';
const router = Router();
const validate = (req,res,next) => { const e=validationResult(req); if(!e.isEmpty()) return res.status(422).json({message:e.array()[0].msg,errors:e.array()}); next(); };
const tokenFor = u => jwt.sign({id:u.id,name:u.name,email:u.email,role:u.role},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||'8h'});
router.post('/register',
 body('name').trim().isLength({min:2,max:100}).withMessage('Name must be 2–100 characters.'),
 body('email').isEmail().normalizeEmail().withMessage('Enter a valid email.'),
 body('password').isLength({min:8}).withMessage('Password must contain at least 8 characters.'), validate,
 async (req,res,next)=>{ try {
  const {name,email,password}=req.body;
  const [exists]=await pool.execute('SELECT id FROM users WHERE email=?',[email]);
  if(exists.length) return res.status(409).json({message:'An account with this email already exists.'});
  const hash=await bcrypt.hash(password,12);
  const [r]=await pool.execute("INSERT INTO users(name,email,password_hash,role) VALUES(?,?,?,'developer')",[name,email,hash]);
  await logActivity(pool,r.insertId,'Account registered',`${name} created an account`);
  const user={id:r.insertId,name,email,role:'developer'};
  res.status(201).json({token:tokenFor(user),user});
 } catch(e){next(e);} });
router.post('/login',
 body('email').isEmail().normalizeEmail(), body('password').notEmpty(), validate,
 async(req,res,next)=>{try{
  const [rows]=await pool.execute('SELECT id,name,email,password_hash,role FROM users WHERE email=?',[req.body.email]);
  if(!rows.length || !(await bcrypt.compare(req.body.password,rows[0].password_hash))) return res.status(401).json({message:'Email or password is incorrect.'});
  const {password_hash,...user}=rows[0];
  await logActivity(pool,user.id,'Signed in',`${user.name} signed in`);
  res.json({token:tokenFor(user),user});
 }catch(e){next(e);} });
router.get('/me',requireAuth,async(req,res,next)=>{try{
 const [rows]=await pool.execute('SELECT id,name,email,role,created_at FROM users WHERE id=?',[req.user.id]);
 if(!rows.length)return res.status(404).json({message:'User not found.'});
 res.json({user:rows[0]});
}catch(e){next(e);}});
export default router;
