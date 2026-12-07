"""Flask application: routes only. Rules are in services.py, SQL in data_access.py."""
import os
import secrets
from datetime import date
from functools import wraps

import psycopg2
from flask import Flask, jsonify, redirect, render_template, request, session

from . import services as svc
from .services import LMSError


def create_app():
    app = Flask(__name__, static_folder="../static", template_folder="../templates")
    secret = os.environ.get("SECRET_KEY")
    if not secret:
        # No key set: use a random one. Sessions then reset on every restart.
        secret = secrets.token_hex(32)
        app.logger.warning("SECRET_KEY is not set, using a random key (logins reset on restart)")
    app.config["SECRET_KEY"] = secret
    app.config["SESSION_COOKIE_HTTPONLY"] = True
    app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
    app.json.sort_keys = False

    # ---------- helpers ----------

    def api_login_required(role=None):
        def wrap(fn):
            @wraps(fn)
            def inner(*args, **kwargs):
                if "user" not in session:
                    return jsonify(error="Please log in first"), 401
                if role and session["user"]["role"] != role:
                    return jsonify(error="You are not allowed to do this"), 403
                return fn(*args, **kwargs)
            return inner
        return wrap

    def page_login_required(role=None):
        def wrap(fn):
            @wraps(fn)
            def inner(*args, **kwargs):
                if "user" not in session:
                    return redirect("/login")
                if role and session["user"]["role"] != role:
                    return redirect("/")
                return fn(*args, **kwargs)
            return inner
        return wrap

    def body():
        data = request.get_json(silent=True)
        if not isinstance(data, dict):
            raise LMSError("Request body must be JSON")
        return data

    def me():
        return session["user"]

    @app.errorhandler(LMSError)
    def handle_lms_error(e):
        return jsonify(error=e.message), e.status

    @app.errorhandler(psycopg2.OperationalError)
    def handle_db_down(e):
        app.logger.error("database error: %s", e)
        return jsonify(error="The database is not available right now, please try again"), 503

    @app.errorhandler(psycopg2.Error)
    def handle_db_error(e):
        app.logger.error("database error: %s", e)
        return jsonify(error="Something went wrong on the server"), 500

    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith("/api/"):
            return jsonify(error="Not found"), 404
        return redirect("/")

    @app.errorhandler(Exception)
    def handle_other(e):
        from werkzeug.exceptions import HTTPException
        wants_json = request.path.startswith("/api/")
        if isinstance(e, HTTPException):
            if wants_json:
                return jsonify(error=e.description), e.code
            return e.description, e.code
        app.logger.exception(e)
        if wants_json:
            return jsonify(error="Something went wrong on the server"), 500
        return "Something went wrong on the server", 500

    # ---------- pages ----------

    @app.get("/")
    def home():
        if "user" not in session:
            return redirect("/login")
        return redirect("/librarian" if me()["role"] == "librarian" else "/hall")

    @app.get("/login")
    def login_page():
        return render_template("login.html")

    @app.get("/hall")
    @page_login_required()
    def hall_page():
        return render_template("hall.html", user=me())

    @app.get("/my-books")
    @page_login_required("member")
    def my_books_page():
        return render_template("my_books.html", user=me())

    @app.get("/librarian")
    @page_login_required("librarian")
    def librarian_page():
        return render_template("librarian.html", user=me())

    # ---------- auth ----------

    @app.post("/api/login")
    def api_login():
        d = body()
        user = svc.login(d.get("role"), d.get("email"), d.get("password"))
        session["user"] = user
        return jsonify(user)

    @app.post("/api/register")
    def api_register():
        d = body()
        user = svc.register_member(d.get("full_name"), d.get("email"), d.get("password"), d.get("phone"))
        session["user"] = user
        return jsonify(user), 201

    @app.post("/api/logout")
    def api_logout():
        session.clear()
        return jsonify(ok=True)

    @app.get("/api/me")
    @api_login_required()
    def api_me():
        return jsonify(me())

    # ---------- catalogue ----------

    @app.get("/api/categories")
    @api_login_required()
    def api_categories():
        return jsonify(svc.list_categories())

    @app.post("/api/categories")
    @api_login_required("librarian")
    def api_add_category():
        return jsonify(svc.add_category(body().get("name"))), 201

    @app.put("/api/categories/<int:category_id>")
    @api_login_required("librarian")
    def api_edit_category(category_id):
        return jsonify(svc.edit_category(category_id, body().get("name")))

    @app.delete("/api/categories/<int:category_id>")
    @api_login_required("librarian")
    def api_delete_category(category_id):
        svc.remove_category(category_id)
        return jsonify(ok=True)

    @app.get("/api/books")
    @api_login_required()
    def api_books():
        return jsonify(svc.search_books(request.args.get("q"), request.args.get("category_id")))

    @app.get("/api/books/<int:book_id>")
    @api_login_required()
    def api_book(book_id):
        return jsonify(svc.get_book(book_id))

    @app.post("/api/books")
    @api_login_required("librarian")
    def api_add_book():
        return jsonify(svc.add_book(body())), 201

    @app.put("/api/books/<int:book_id>")
    @api_login_required("librarian")
    def api_edit_book(book_id):
        return jsonify(svc.edit_book(book_id, body()))

    @app.delete("/api/books/<int:book_id>")
    @api_login_required("librarian")
    def api_delete_book(book_id):
        svc.remove_book(book_id)
        return jsonify(ok=True)

    # ---------- borrowing ----------

    @app.post("/api/borrow")
    @api_login_required("member")
    def api_borrow():
        record = svc.request_borrow(me()["id"], body().get("book_id"))
        return jsonify(message="Request sent, collect the book from the library", borrowing=record), 201

    @app.post("/api/borrow/direct")
    @api_login_required("librarian")
    def api_direct_borrow():
        d = body()
        record = svc.direct_borrow(me()["id"], d.get("member_id"), d.get("book_id"))
        return jsonify(message="Borrow recorded", borrowing=record), 201

    @app.get("/api/borrowings")
    @api_login_required()
    def api_borrowings():
        return jsonify(svc.borrowings_for(me()["role"], me()["id"], request.args.get("status")))

    @app.post("/api/borrowings/<int:borrow_id>/approve")
    @api_login_required("librarian")
    def api_approve(borrow_id):
        return jsonify(message="Request approved", borrowing=svc.approve(borrow_id, me()["id"]))

    @app.post("/api/borrowings/<int:borrow_id>/reject")
    @api_login_required("librarian")
    def api_reject(borrow_id):
        record = svc.reject(borrow_id, me()["id"])
        message = "Request rejected, the copy is available again"
        if record.get("offered_to"):
            message = "Request rejected, the copy was given to " + record["offered_to"] + " from the queue (waiting for approval)"
        return jsonify(message=message, borrowing=record)

    @app.post("/api/borrowings/<int:borrow_id>/return")
    @api_login_required("librarian")
    def api_return(borrow_id):
        record = svc.return_book(borrow_id, me()["id"])
        message = "Return recorded"
        if record.get("offered_to"):
            message = "Return recorded, the copy was given to " + record["offered_to"] + " from the queue (waiting for approval)"
        return jsonify(message=message, borrowing=record)

    @app.post("/api/borrowings/<int:borrow_id>/renew")
    @api_login_required("member")
    def api_renew(borrow_id):
        record = svc.renew(borrow_id, me()["id"])
        return jsonify(message="Renewed, the new due date is " + record["due_date"].strftime("%d %b %Y"),
                       borrowing=record)

    # ---------- reservations ----------

    @app.post("/api/reserve")
    @api_login_required("member")
    def api_reserve():
        record = svc.reserve(me()["id"], body().get("book_id"))
        return jsonify(message="You are number " + str(record["position"]) + " in the queue", reservation=record), 201

    @app.get("/api/reservations")
    @api_login_required()
    def api_reservations():
        return jsonify(svc.reservations_for(me()["role"], me()["id"]))

    @app.post("/api/reservations/<int:reservation_id>/cancel")
    @api_login_required("member")
    def api_cancel_reservation(reservation_id):
        return jsonify(message="Reservation cancelled",
                       reservation=svc.cancel_reservation(reservation_id, me()["id"]))

    # ---------- librarian ----------

    @app.get("/api/members")
    @api_login_required("librarian")
    def api_members():
        return jsonify(svc.members())

    @app.get("/api/dashboard")
    @api_login_required("librarian")
    def api_dashboard():
        return jsonify(svc.dashboard())

    return app
