(() => {
  const form=document.getElementById('booking-form'); if(!form)return;
  const dateInput=document.getElementById('preferredDate'), alertBox=document.getElementById('booking-alert'), submitButton=document.getElementById('submit-booking');
  dateInput.min=new Date().toISOString().slice(0,10);
  const showMessage=(message,type)=>{alertBox.className=`alert alert-${type}`;alertBox.textContent=message;alertBox.scrollIntoView({behavior:'smooth',block:'center'});};
  form.addEventListener('submit',async event=>{
    event.preventDefault();alertBox.classList.add('d-none');
    if(!form.checkValidity()){form.classList.add('was-validated');showMessage('Please check the form and complete all required fields.','warning');return;}
    const data=Object.fromEntries(new FormData(form).entries());data.students=Number(data.students);
    submitButton.disabled=true;submitButton.innerHTML='<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Submitting...';
    try{const response=await fetch('/api/bookings',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});const result=await response.json();if(!response.ok)throw new Error(result.error||'Unable to submit your request.');form.reset();form.classList.remove('was-validated');dateInput.min=new Date().toISOString().slice(0,10);showMessage(`${result.message} Your reference number is #${result.bookingId}. The date is not confirmed until our team contacts you.`,'success');}
    catch(error){showMessage(error.message||'A network error occurred. Please try again.','danger');}
    finally{submitButton.disabled=false;submitButton.innerHTML='Submit booking request <i class="bi bi-arrow-right ms-2"></i>';}
  });
})();
